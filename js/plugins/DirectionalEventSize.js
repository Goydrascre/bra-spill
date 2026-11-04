//=============================================================================
// DirectionalEventSize.js  (v2)
//=============================================================================

/*:
 * @plugindesc v2.0 Gives events a hitbox that changes with the direction they face. Works alongside pixel movement and chase plugins.
 * @author Claude
 *
 * @param Offset X
 * @desc Shift every event hitbox horizontally, in tiles (positive = right).
 * @type number
 * @decimals 2
 * @min -20
 * @default 0
 *
 * @param Offset Y
 * @desc Shift every event hitbox vertically, in tiles (positive = down).
 * @type number
 * @decimals 2
 * @min -20
 * @default 0
 *
 * @param Player Width
 * @desc Width of the player's own hitbox, in tiles.
 * @type number
 * @decimals 2
 * @min 0.1
 * @default 1
 *
 * @param Player Height
 * @desc Height of the player's own hitbox, in tiles.
 * @type number
 * @decimals 2
 * @min 0.1
 * @default 1
 *
 * @param Block Player
 * @desc Stop the player from walking into sized events (needs the movement plugin to go through canPass).
 * @type boolean
 * @default true
 *
 * @param Show Hitbox
 * @desc Draw a red box over sized events so you can tune the size/offset. Turn off for release.
 * @type boolean
 * @default false
 *
 * @help
 * ============================================================================
 * DirectionalEventSize v2
 * ============================================================================
 * Sizes are in TILES (decimals allowed). Width = horizontal, height = vertical.
 *
 * PLUGIN COMMANDS (event command "Plugin Command")
 *
 *   EventSize this Vertical 2 3     Up + Down: 2 wide, 3 tall
 *   EventSize this Horizontal 3 2   Left + Right: 3 wide, 2 tall
 *   EventSize this Up 2 3           Just one direction (Up/Down/Left/Right)
 *   EventSize this All 2 2          Fallback for directions without their own size
 *   EventSize 5 Vertical 2 3        Target event ID 5 instead of "this"
 *   EventSize this Clear            Remove all sizes from the event
 *
 * Sizes set by command are saved with the game, so you only need to run
 * them once (for example on a page that runs once and then switches to
 * the enemy's real page with a self switch).
 *
 * NOTETAGS (optional, in the event's Note box, same idea)
 *
 *   <SizeUp: 2,3>  <SizeDown: 2,3>  <SizeLeft: 3,2>  <SizeRight: 3,2>
 *   <Size: 2,2>    (fallback)
 *
 * A size set by plugin command wins over the note.
 *
 * ANCHORING
 * The hitbox is centered horizontally on the event's tile and grows UPWARD
 * from the bottom of that tile, like a normal sprite. Place the event on
 * the bottom-center tile of the enemy. Use Offset X/Y to adjust, and turn on
 * "Show Hitbox" to see the box while you test.
 *
 * WHAT IT DOES / DOESN'T DO
 *  - Player Touch and Event Touch triggers fire when the player's box
 *    overlaps the event's box (checked every frame by this plugin, so it
 *    doesn't depend on your pixel movement plugin).
 *  - It does NOT change how the event itself moves, so chase plugins
 *    (YEP Event Chase Player) are left alone.
 *  - "Block Player" tries to stop the player from walking into the box. If
 *    your pixel movement plugin doesn't use canPass, this part won't take
 *    effect. Put this plugin BELOW the movement plugin in the plugin list.
 */

(function() {
    'use strict';

    var params = PluginManager.parameters('DirectionalEventSize');
    var offsetX = Number(params['Offset X'] || 0);
    var offsetY = Number(params['Offset Y'] || 0);
    var playerW = Number(params['Player Width'] || 1);
    var playerH = Number(params['Player Height'] || 1);
    var blockPlayer = String(params['Block Player'] || 'true') === 'true';
    var showHitbox = String(params['Show Hitbox'] || 'false') === 'true';

    var DIR_NAMES = { 2: 'down', 4: 'left', 6: 'right', 8: 'up' };

    //-------------------------------------------------------------------------
    // Saved sizes (set by plugin command)
    //-------------------------------------------------------------------------

    function savedSizes(mapId, eventId, create) {
        if (!$gameSystem._dirEventSizes) {
            if (!create) return null;
            $gameSystem._dirEventSizes = {};
        }
        var key = mapId + '_' + eventId;
        if (!$gameSystem._dirEventSizes[key] && create) {
            $gameSystem._dirEventSizes[key] = {};
        }
        return $gameSystem._dirEventSizes[key] || null;
    }

    var _Game_Interpreter_pluginCommand = Game_Interpreter.prototype.pluginCommand;
    Game_Interpreter.prototype.pluginCommand = function(command, args) {
        _Game_Interpreter_pluginCommand.call(this, command, args);
        if (String(command).toLowerCase() !== 'eventsize') return;

        var target = String(args[0] || 'this').toLowerCase();
        var eventId = (target === 'this') ? this._eventId : Number(target);
        if (!eventId) return;

        var sub = String(args[1] || '').toLowerCase();
        if (sub === 'clear') {
            if ($gameSystem._dirEventSizes) {
                delete $gameSystem._dirEventSizes[$gameMap.mapId() + '_' + eventId];
            }
            return;
        }

        var w = Number(args[2]);
        var h = Number(args[3]);
        if (isNaN(w) || isNaN(h)) return;

        var groups = {
            up: ['up'], down: ['down'], left: ['left'], right: ['right'],
            all: ['all'], vertical: ['up', 'down'], horizontal: ['left', 'right']
        };
        var dirs = groups[sub];
        if (!dirs) return;

        var entry = savedSizes($gameMap.mapId(), eventId, true);
        dirs.forEach(function(d) { entry[d] = { w: w, h: h }; });
    };

    //-------------------------------------------------------------------------
    // Notetags (cached per event)
    //-------------------------------------------------------------------------

    Game_Event.prototype.noteSizes = function() {
        if (this._noteSizes === undefined) {
            this._noteSizes = {};
            var data = this.event();
            var note = data && data.note ? data.note : '';
            var re = /<Size(Up|Down|Left|Right)?\s*:\s*([\d.]+)\s*[,xX]\s*([\d.]+)\s*>/gi;
            var m;
            while ((m = re.exec(note)) !== null) {
                var key = m[1] ? m[1].toLowerCase() : 'all';
                this._noteSizes[key] = { w: Number(m[2]), h: Number(m[3]) };
            }
        }
        return this._noteSizes;
    };

    // Size for the direction the event currently faces, or null.
    Game_Event.prototype.currentSize = function() {
        var d = DIR_NAMES[this.direction()];
        var saved = savedSizes(this._mapId, this._eventId, false) || {};
        var note = this.noteSizes();
        return saved[d] || saved.all || note[d] || note.all || null;
    };

    // Hitbox in tile coordinates, or null for normal events.
    Game_Event.prototype.sizeRect = function() {
        var s = this.currentSize();
        if (!s) return null;
        var cx = this._realX + 0.5 + offsetX;
        var bottom = this._realY + 1 + offsetY;
        return { l: cx - s.w / 2, r: cx + s.w / 2, t: bottom - s.h, b: bottom };
    };

    //-------------------------------------------------------------------------
    // Rectangle helpers
    //-------------------------------------------------------------------------

    function playerRect(x, y) {
        var cx = x + 0.5;
        var bottom = y + 1;
        return { l: cx - playerW / 2, r: cx + playerW / 2, t: bottom - playerH, b: bottom };
    }

    function overlap(a, b) {
        return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    }

    function activeSizedEvents() {
        return $gameMap.events().filter(function(ev) {
            return !ev._erased && ev.currentSize();
        });
    }

    //-------------------------------------------------------------------------
    // Touch triggers (Player Touch / Event Touch) based on box overlap
    //-------------------------------------------------------------------------

    var _Game_Player_update = Game_Player.prototype.update;
    Game_Player.prototype.update = function(sceneActive) {
        _Game_Player_update.call(this, sceneActive);
        if (sceneActive) this.checkSizedEventTouch();
    };

    Game_Player.prototype.checkSizedEventTouch = function() {
        if ($gameMap.isEventRunning() || $gameMap.isAnyEventStarting()) return;
        if (!this.canStartLocalEvents()) return;
        var p = playerRect(this._realX, this._realY);
        var events = activeSizedEvents();
        for (var i = 0; i < events.length; i++) {
            var ev = events[i];
            if (!ev.isTriggerIn([1, 2]) || !ev.isNormalPriority()) continue;
            if (overlap(p, ev.sizeRect())) {
                ev.start();
                return;
            }
        }
    };

    //-------------------------------------------------------------------------
    // Block the player from walking into a sized event
    //-------------------------------------------------------------------------

    if (blockPlayer) {
        var _Game_Player_canPass = Game_Player.prototype.canPass;
        Game_Player.prototype.canPass = function(x, y, d) {
            if (!_Game_Player_canPass.call(this, x, y, d)) return false;
            var step = this.distancePerFrame();
            var nx = x + (d === 6 ? step : d === 4 ? -step : 0);
            var ny = y + (d === 2 ? step : d === 8 ? -step : 0);
            var now = playerRect(x, y);
            var next = playerRect(nx, ny);
            var events = activeSizedEvents();
            for (var i = 0; i < events.length; i++) {
                var ev = events[i];
                if (ev.isThrough() || !ev.isNormalPriority()) continue;
                var r = ev.sizeRect();
                // Allow moving out if already overlapping
                if (overlap(next, r) && !overlap(now, r)) return false;
            }
            return true;
        };
    }

    //-------------------------------------------------------------------------
    // Debug: draw the hitbox
    //-------------------------------------------------------------------------

    if (showHitbox) {
        var _Sprite_Character_update = Sprite_Character.prototype.update;
        Sprite_Character.prototype.update = function() {
            _Sprite_Character_update.call(this);
            this.updateHitboxDebug();
        };

        Sprite_Character.prototype.updateHitboxDebug = function() {
            var ch = this._character;
            var s = (ch instanceof Game_Event && !ch._erased) ? ch.currentSize() : null;
            if (!s) {
                if (this._hitboxSprite) this._hitboxSprite.visible = false;
                return;
            }
            var tw = $gameMap.tileWidth();
            var th = $gameMap.tileHeight();
            var w = Math.ceil(s.w * tw);
            var h = Math.ceil(s.h * th);
            if (!this._hitboxSprite) {
                this._hitboxSprite = new Sprite();
                this.addChild(this._hitboxSprite);
            }
            var sp = this._hitboxSprite;
            var key = w + 'x' + h;
            if (sp._hitboxKey !== key) {
                sp._hitboxKey = key;
                var bmp = new Bitmap(w, h);
                bmp.fillRect(0, 0, w, h, 'rgba(255,0,0,0.25)');
                bmp.fillRect(0, 0, w, 2, '#ff0000');
                bmp.fillRect(0, h - 2, w, 2, '#ff0000');
                bmp.fillRect(0, 0, 2, h, '#ff0000');
                bmp.fillRect(w - 2, 0, 2, h, '#ff0000');
                sp.bitmap = bmp;
            }
            sp.visible = true;
            sp.x = -w / 2 + offsetX * tw;
            sp.y = -h + offsetY * th + ch.shiftY();
        };
    }

})();