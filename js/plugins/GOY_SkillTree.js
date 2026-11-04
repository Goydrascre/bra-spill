//=============================================================================
// GOY_SkillTree.js
// Rough draft v0.1 — per-actor skill tree accessible from the main menu
//=============================================================================

/*:
 * @plugindesc [v0.1] Per-character Skill Tree accessible from the menu (rough draft)
 * @author Goy
 *
 * @help
 * ROUGH DRAFT - basic structure only.
 *
 * Each actor gets their own tree of nodes. Nodes cost skill points (SP) to
 * unlock and can require other nodes to be unlocked first (prerequisites).
 * Unlocking a node learns a skill (or grants a stat bonus, extendable later).
 *
 * Opening Skill Tree from the menu first lets you hover between party
 * members (same actor-select screen used by Equip/Skill/Status) - press OK
 * on a character to enter their tree specifically. Inside that tree, Page
 * Up/Page Down still lets you flip to another character without backing out
 * first. Each actor's unlocked nodes and SP are tracked completely
 * separately.
 *
 * ---------------------------------------------------------------------------
 * DEFINE TREES BELOW in Goy.SkillTree.data
 * Each actor ID maps to an array of nodes:
 *   id           - unique string id for this node
 *   name         - display name
 *   icon         - icon index
 *   skillId      - database skill ID learned on unlock (0 = none)
 *   cost         - SP cost to unlock
 *   requires     - array of node ids that must be unlocked first
 *   x, y         - grid position (NOT pixels - see Goy.SkillTree.gridX/Y
 *                  below for the pixel spacing). Nodes are placed freely
 *                  based on these, not in a scrolling list.
 *   desc         - (optional) shown in the info box when hovered
 *
 * Each actor can also have their own background picture - set the filename
 * (saved in img/pictures/, no extension) in Goy.SkillTree.background below.
 *
 * GATE NODES: a node can optionally use a picture instead of an icon, and/or
 * require the party to hold a specific item to unlock it:
 *   image        - (optional) filename in img/pictures/ (no extension) drawn
 *                  in place of the normal icon, scaled to nodeSize x nodeSize.
 *   gateItemId   - (optional) Database > Items ID. The party must have at
 *                  least 1 of this item to unlock the node. The item is
 *                  consumed (1 removed from inventory) when the node is
 *                  unlocked. Combine this with "requires" on OTHER nodes
 *                  (pointing back at this gate's id) so unlocking the gate is
 *                  what makes those further nodes reachable.
 *   gatedBy      - (optional) id of a gate node. While that gate node is
 *                  still locked, this node cannot be hovered/selected at all
 *                  (the cursor skips over it, and clicking it does nothing).
 *                  Once the gate node is unlocked, this node becomes
 *                  hoverable/selectable normally. This is purely a UI/cursor
 *                  restriction - "requires" is still what actually gates
 *                  whether it can be unlocked.
 *
 * Gate pictures/glows are drawn inside the bottom info window, just under
 * its text, so the part of a gate picture that overlaps the description box
 * stays visible behind the description text.
 *
 * RAW STAT UPGRADE (no skill learned): leave skillId at 0 and instead set
 * paramId + paramValue on the node. paramId is which stat to raise:
 *   0 = MHP   1 = MMP   2 = ATK   3 = DEF   4 = MAT   5 = MDF   6 = AGI   7 = LUK
 * paramValue is the flat amount added once the node is unlocked (stacks with
 * every other unlocked paramId node for that actor). Give it a "name" and
 * "icon" too since there's no skill to pull those from automatically, e.g.:
 *   { id: "a1_hp1", skillId: 0, paramId: 0, paramValue: 20, cost: 2,
 *     requires: ["a1_root"], name: "Vitality Up", icon: 48, x: 1, y: 2 }
 *
 * Moving the cursor (arrow keys, or hovering with mouse/touch) over a node
 * updates the info box at the bottom of the screen with that node's name,
 * cost/unlocked status, and description. Pressing OK attempts to unlock
 * whichever node is currently selected.
 *
 * SP is currently granted 1 per level up. Change Goy.SkillTree.spPerLevel
 * or hook into your own level-up/quest logic to award more.
 *
 * Menu command "Skill Tree" is added automatically. Requires the actor
 * to be a party member.
 *
 * Pressing P while walking on the map also opens the Skill Tree directly
 * (only while movement/menu input is otherwise allowed, same as the menu
 * button - e.g. not during events or messages).
 *
 * COMPATIBILITY: MK_UICustomizer replaces the menu's command list entirely
 * (it builds commands from its own plugin parameters instead of the normal
 * RPG Maker method), so this plugin adds "Skill Tree" directly onto the
 * finished command window after it's built, rather than through the normal
 * add-command hook. This works whether MK_UICustomizer and/or MOG_SceneMenu
 * are ON or OFF, and regardless of where GOY_SkillTree sits in your plugin
 * list.
 *
 * NOTE: because MK_UICustomizer sizes the command window based on its own
 * known command count, the added "Skill Tree" row may render slightly
 * clipped at the bottom of the window when MK_UICustomizer is ON. It's
 * still fully clickable/selectable - it's a cosmetic-only side effect. For
 * a pixel-perfect fit, add a "Skill Tree" entry directly to MK_UICustomizer's
 * own "Menu Commands" parameter instead, with:
 *   action: Jump to...   destination: Goy.SkillTree.Scene_SkillTree
 *   isPersonal: false
 * ---------------------------------------------------------------------------
 */

var Goy = Goy || {};
Goy.SkillTree = {};

Goy.SkillTree.spPerLevel = 1;

// ---- Tree definitions (EDIT THIS) -----------------------------------------
// IMPORTANT: "skillId" is the only thing that decides what gets learned - it
// must be the ID number of a real entry in Database > Skills. The "name",
// "icon", and "desc" fields below are just FALLBACKS used only if skillId is
// 0/missing (e.g. for a pure stat-bonus node with no skill attached) -
// whenever skillId points to a real skill, its name/icon/description are
// pulled straight from the database automatically, so they can't drift out
// of sync with what's actually in your Skills tab.
//
// Nodes can branch: give two nodes the same "requires" parent but different
// y values to create parallel lines that diverge from a shared node (see
// actor 1 below - the offense line sits above the root, the defense line
// sits below it, both branching off "a1_root").
//
// Replace the skillId numbers below with real IDs from YOUR Database >
// Skills list before testing - 1-7 here are just placeholders.
Goy.SkillTree.data = {
    1: [ // Actor ID 1
        { id: "a1_root",  skillId: 20, cost: 1, requires: [],          x: -0.4, y: 0 },
        // Top branch (offense line)
        { id: "a1_pow1",  skillId: 11, cost: 2, requires: ["a1_root"],  x: 0.4, y: -0.9 },
        { id: "a1_pow1.5",  skillId: 18, cost: 2, requires: ["a1_pow1"],  x: 0.4, y: -1.4 },

        { id: "a1_ATK1", skillId: 0, paramId: 2, paramValue: 2, cost: 2, requires: ["a1_pow1"], name: "Attack up", icon: 34, x: 0.4, y: -0.4},
        
        { id: "a1_pow2",  gatedBy: "a1_gate", skillId: 3, cost: 3, requires: ["a1_pow1"],  x: 2, y: -1 },
        // Bottom branch (defense line)
        { id: "a1_def1",  skillId: 6, cost: 2, requires: ["a1_root"],  x: 1, y: 1 },
        { id: "a1_def2",  skillId: 7, cost: 3, requires: ["a1_def1"],  x: 2, y: 1 },
        // Gate node - uses img/pictures/SkillGate.png instead of an icon and
        // requires holding item ID 6 to unlock (the item is consumed on
        // unlock). Nothing past it ("a1_gated1") can be unlocked until this
        // gate itself is unlocked.
        { id: "a1_gate",  skillId: 0, cost: 0, requires: [], gateItemId: 6, image: "SkillGate", name: "???", x: 2.51, y: 0 },
        { id: "a1_gate2",  skillId: 0, cost: 0, requires: ["a1_gate"], gateItemId: 6, image: "SkillGate", name: "???", x: 4.79, y: 0 },
        { id: "a1_gate3",  skillId: 0, cost: 0, requires: ["a1_gate2"], gateItemId: 6, image: "SkillGate", name: "???", x: 7.07, y: 0 },
        // Raw stat upgrade example - no skillId, just raises a stat when
        // unlocked (see the paramId/paramValue docs above).
    ],
    2: [ // Actor ID 2
        { id: "a2_root",  skillId: 4, cost: 1, requires: [],           x: 0, y: 0 },
        { id: "a2_heal1", skillId: 5, cost: 2, requires: ["a2_root"],  x: 1, y: 0 },
    ]
    // add more actors here...
};

// Resolves a node's display name/icon/description - prefers the real
// database skill (via skillId) and only falls back to the node's own
// name/icon/desc fields when skillId is 0 or missing.
Goy.SkillTree.nodeName = function(node) {
    if (node.skillId && $dataSkills[node.skillId]) return $dataSkills[node.skillId].name;
    return node.name || "???";
};
Goy.SkillTree.nodeIcon = function(node) {
    if (node.skillId && $dataSkills[node.skillId]) return $dataSkills[node.skillId].iconIndex;
    return node.icon || 0;
};
Goy.SkillTree.nodeDesc = function(node) {
    if (node.skillId && $dataSkills[node.skillId] && $dataSkills[node.skillId].description) {
        return $dataSkills[node.skillId].description;
    }
    var desc = node.desc || "";
    if (node.gateItemId && $dataItems[node.gateItemId]) {
        var itemName = $dataItems[node.gateItemId].name;
        var req = "Requires: " + itemName;
        desc = desc ? (desc + "\n" + req) : req;
    }
    return desc;
};
// Filename (img/pictures/, no extension) to draw instead of the normal icon,
// or "" if this node just uses a regular icon.
Goy.SkillTree.nodeImage = function(node) {
    return node.image || "";
};

// ---- Per-actor backgrounds (EDIT THIS) -------------------------------------
// Filenames must match a picture saved in img/pictures/ (no extension here).
// Recommended size: 816x624 (full screen) so it fills the tree scene cleanly.
Goy.SkillTree.background = {
    1: "SkillTree_Actor1",
    2: "SkillTree_Actor2"
    // add more actors here... falls back to no background image if missing.
};

// ---- Node layout (EDIT THESE to taste) --------------------------------------
Goy.SkillTree.gridX = 140;   // pixels per 1 unit of node.x
Goy.SkillTree.gridY = 110;   // pixels per 1 unit of node.y
Goy.SkillTree.originX = 80;  // pixel position of node.x = 0
Goy.SkillTree.nodeSize = 64; // width/height of each node's icon box
// Size of the pulsing hover-glow circle on gate nodes, as a multiple of the
// circle bitmap (which is drawn at nodeSize x nodeSize). 1.0 = same size as
// the node box; raise it to make the glow bigger, lower it to shrink it.
// >>> CHANGE THIS NUMBER TO RESIZE THE GATE HOVER GLOW <<<
Goy.SkillTree.gateGlowScale = 1.6;
// Extra vertical shift (in pixels) applied to gate pictures and their hover
// glow. Positive = lower on screen, negative = higher.
// >>> CHANGE THIS NUMBER TO MOVE THE GATES UP/DOWN <<<
Goy.SkillTree.gateOffsetY = 60;
Goy.SkillTree.infoHeight = 200; // height of the bottom info/description box - bump this up if your descriptions wrap to more lines
// Note: the vertical origin (node.y = 0) is automatically centered in the
// tree window, so branches can extend both up (negative y) and down
// (positive y) - there's no separate originY to set.

// ---- Game_Actor extensions --------------------------------------------------
Object.defineProperties(Game_Actor.prototype, {
    skillTreeSP: {
        get: function() { return this._skillTreeSP || 0; },
        configurable: true
    }
});

var Goy_GameActor_setup = Game_Actor.prototype.setup;
Game_Actor.prototype.setup = function(actorId) {
    Goy_GameActor_setup.call(this, actorId);
    this._skillTreeSP = 0;
    this._skillTreeUnlocked = [];
};

var Goy_GameActor_levelUp = Game_Actor.prototype.levelUp;
Game_Actor.prototype.levelUp = function() {
    Goy_GameActor_levelUp.call(this);
    this._skillTreeSP = (this._skillTreeSP || 0) + Goy.SkillTree.spPerLevel;
};

Game_Actor.prototype.skillTreeIsUnlocked = function(nodeId) {
    this._skillTreeUnlocked = this._skillTreeUnlocked || [];
    return this._skillTreeUnlocked.contains(nodeId);
};

// Sums the paramValue of every unlocked skill-tree node for this actor that
// targets the given paramId (a raw stat upgrade node - see the paramId/
// paramValue docs above the tree data).
Game_Actor.prototype.skillTreeParamBonus = function(paramId) {
    var nodes = Goy.SkillTree.data[this.actorId()] || [];
    var total = 0;
    for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        if (node.paramId === paramId && node.paramValue && this.skillTreeIsUnlocked(node.id)) {
            total += node.paramValue;
        }
    }
    return total;
};

var Goy_GameActor_paramPlus = Game_Actor.prototype.paramPlus;
Game_Actor.prototype.paramPlus = function(paramId) {
    return Goy_GameActor_paramPlus.call(this, paramId) + this.skillTreeParamBonus(paramId);
};

Game_Actor.prototype.skillTreeCanUnlock = function(node) {
    if (this.skillTreeIsUnlocked(node.id)) return false;
    if (this.skillTreeSP < node.cost) return false;
    if (node.gateItemId && $gameParty.numItems($dataItems[node.gateItemId]) < 1) return false;
    return node.requires.every(function(reqId) {
        return this.skillTreeIsUnlocked(reqId);
    }, this);
};

Game_Actor.prototype.skillTreeUnlock = function(node) {
    if (!this.skillTreeCanUnlock(node)) return false;
    this._skillTreeSP -= node.cost;
    if (node.gateItemId) $gameParty.loseItem($dataItems[node.gateItemId], 1);
    this._skillTreeUnlocked.push(node.id);
    if (node.skillId) this.learnSkill(node.skillId);
    return true;
};

// ---- Menu command -----------------------------------------------------------
// Hooked onto createCommandWindow (not addOriginalCommands) so it still works
// even when another plugin (e.g. MK_UICustomizer) replaces makeCommandList
// entirely and skips the normal add-command hook. This runs after the window
// is fully built, whatever built it, and appends the command directly.
var Goy_SceneMenu_createCommandWindow = Scene_Menu.prototype.createCommandWindow;
Scene_Menu.prototype.createCommandWindow = function() {
    Goy_SceneMenu_createCommandWindow.call(this);

    var win = this._commandWindow;
    var alreadyAdded = win._list.some(function(cmd) { return cmd.symbol === "skillTree"; });
    if (!alreadyAdded) {
        // Insert as the 3rd command (index 2) instead of appending at the
        // end. Clamped so it still works if there are fewer than 2 commands.
        var insertAt = Math.min(2, win._list.length);
        win._list.splice(insertAt, 0, {
            name: "Skill Tree",
            symbol: "skillTree",
            enabled: $gameParty.members().length > 0,
            ext: null
        });
        // NOTE: do not call win.refresh() here - it internally calls
        // clearCommandList() + makeCommandList(), which would rebuild the
        // list from scratch and wipe out the command we just added.
        // Redraw directly instead, without touching the list.
        win.createContents();
        win.drawAllItems();
    }
    win.setHandler("skillTree", this.commandSkillTree.bind(this));
};

Scene_Menu.prototype.commandSkillTree = function() {
    // With only one party member, some menu plugins (Moghunter's
    // MOG_SceneMenu included) auto-confirm the actor-select window instead
    // of waiting for real input. That fires the OLD "ok" handler (still
    // pointing at onPersonalOk from commandPersonal(), since we haven't
    // rebound it yet) before we get a chance to swap it - sending the
    // player into the wrong scene, or into Scene_SkillTree without a valid
    // menu actor set up, causing "undefined" errors. With 2+ members the
    // player has to manually confirm, so by then our handlers are already
    // bound and everything works. Sidestep the whole issue: with exactly
    // one member there's nothing to choose between anyway, so skip the
    // actor-select screen and open the tree directly for that actor.
    if ($gameParty.members().length === 1) {
        $gameParty.setMenuActor($gameParty.members()[0]);
        SceneManager.push(Scene_SkillTree);
        return;
    }
    // Reuse the same actor-select setup Equip/Skill/Status use (this also
    // triggers MOG_SceneMenu's actor glow/flash effect, since that's tied
    // specifically to commandPersonal/onPersonalOk/onPersonalCancel).
    this.commandPersonal();
    this._statusWindow.setHandler("ok", this.onSkillTreeActorOk.bind(this));
    this._statusWindow.setHandler("cancel", this.onSkillTreeActorCancel.bind(this));
};

Scene_Menu.prototype.onSkillTreeActorOk = function() {
    // Mirror MOG_SceneMenu's own onPersonalOk cleanup so the glow effect
    // turns off correctly (harmless no-ops when MOG_SceneMenu is off).
    this._flashActive = false;
    if (this._characters) {
        for (var i = 0; i < this._characters.length; i++) {
            this._characters[i]._char.setBlendColor([0, 0, 0, 0]);
        }
    }
    if (this._selField) { this._selField.visible = true; }

    var actor = $gameParty.members()[this._statusWindow.index()];
    $gameParty.setMenuActor(actor);
    SceneManager.push(Scene_SkillTree);
};

Scene_Menu.prototype.onSkillTreeActorCancel = function() {
    this._flashActive = false;
    if (this._characters) {
        for (var i = 0; i < this._characters.length; i++) {
            this._characters[i]._char.setBlendColor([0, 0, 0, 0]);
        }
    }
    if (this._selField) { this._selField.visible = true; }

    this._statusWindow.deselect();
    // Restore Item/Skill/Equip/etc's own "ok" handler so the status window
    // behaves normally again the next time one of those is chosen.
    this._statusWindow.setHandler("ok", this.onPersonalOk.bind(this));
    this._statusWindow.setHandler("cancel", this.onPersonalCancel.bind(this));
    this._commandWindow.activate();
};

// ---- Scene_SkillTree ---------------------------------------------------------
function Scene_SkillTree() {
    this.initialize.apply(this, arguments);
}

Scene_SkillTree.prototype = Object.create(Scene_MenuBase.prototype);
Scene_SkillTree.prototype.constructor = Scene_SkillTree;

Scene_SkillTree.prototype.initialize = function() {
    Scene_MenuBase.prototype.initialize.call(this);
};

Scene_SkillTree.prototype.create = function() {
    Scene_MenuBase.prototype.create.call(this);

    // Behave like vanilla Equip/Skill: work on one actor at a time via
    // $gameParty's shared "menu actor", switchable with Page Up/Down.
    if (!$gameParty.menuActor() || !$gameParty.members().contains($gameParty.menuActor())) {
        $gameParty.setMenuActor($gameParty.members()[0]);
    }
    this.updateActor();

    // Per-actor background picture, inserted just behind the window layer
    // so it sits above Scene_MenuBase's default backdrop but below the UI.
    this._background = new Sprite();
    this.addChildAt(this._background, this.children.indexOf(this._windowLayer));
    this.refreshBackground();

    this._headerWindow = new Window_SkillTreeHeader(0, 0, Graphics.boxWidth, 72);
    this._headerWindow.setActor(this._actor);
    this._headerWindow.setBackgroundType(2); // transparent, so the picture shows through
    this.addWindow(this._headerWindow);

    var infoHeight = Goy.SkillTree.infoHeight;
    this._treeWindow = new Window_SkillTreeNodes(0, 72, Graphics.boxWidth, Graphics.boxHeight - 72 - infoHeight);
    this._treeWindow.setBackgroundType(2);
    this._treeWindow.setActor(this._actor);
    this._treeWindow.setHandler("ok", this.onNodeOk.bind(this));
    this._treeWindow.setHandler("cancel", this.popScene.bind(this));
    this._treeWindow.setHandler("pagedown", this.nextActor.bind(this));
    this._treeWindow.setHandler("pageup", this.previousActor.bind(this));
    this.addWindow(this._treeWindow);

    this._infoWindow = new Window_SkillTreeInfo(0, Graphics.boxHeight - infoHeight, Graphics.boxWidth, infoHeight);
    this.addWindow(this._infoWindow);
    this._treeWindow.setInfoWindow(this._infoWindow);

    this._treeWindow.activate();
    this._treeWindow.select(0);
};

Scene_SkillTree.prototype.refreshBackground = function() {
    var name = Goy.SkillTree.background[this._actor.actorId()];
    this._background.bitmap = name ? ImageManager.loadPicture(name) : null;
};

// Called by Scene_MenuBase's built-in nextActor()/previousActor() (bound to
// Page Up/Down) after this._actor has already been updated to the new one.
Scene_SkillTree.prototype.onActorChange = function() {
    this._headerWindow.setActor(this._actor);
    this._treeWindow.setActor(this._actor);
    this.refreshBackground();
    this._treeWindow.activate();
    this._treeWindow.select(0);
};

// Show the Page Up/Down touch buttons, same as Equip/Skill/Status scenes.
Scene_SkillTree.prototype.needsPageButtons = function() {
    return true;
};

Scene_SkillTree.prototype.onNodeOk = function() {
    var node = this._treeWindow.currentNode();
    if (node && this._actor.skillTreeUnlock(node)) {
        SoundManager.playRecovery();
        this._headerWindow.refresh();
        this._treeWindow.refresh();
        this._infoWindow.refresh();
    } else {
        SoundManager.playBuzzer();
    }
    this._treeWindow.activate();
};

// ---- Window_SkillTreeHeader ---------------------------------------------------
// Small header showing the current actor's name and SP, plus a reminder of
// how to switch characters.
function Window_SkillTreeHeader() {
    this.initialize.apply(this, arguments);
}
Window_SkillTreeHeader.prototype = Object.create(Window_Base.prototype);
Window_SkillTreeHeader.prototype.constructor = Window_SkillTreeHeader;

Window_SkillTreeHeader.prototype.initialize = function(x, y, w, h) {
    Window_Base.prototype.initialize.call(this, x, y, w, h);
    this._actor = null;
};

Window_SkillTreeHeader.prototype.setActor = function(actor) {
    if (this._actor === actor) return;
    this._actor = actor;
    this.refresh();
};

Window_SkillTreeHeader.prototype.refresh = function() {
    this.contents.clear();
    if (!this._actor) return;
    this.drawText(this._actor.name(), 0, 0, 300);
    this.drawText("SP: " + this._actor.skillTreeSP, 0, this.lineHeight(), 200);
    this.drawText("Page Up/Down: switch character", this.contentsWidth() - 320, this.lineHeight(), 320, "right");
};

// ---- Window_SkillTreeNodes -----------------------------------------------------
// Nodes are drawn at free x/y positions (from each node's data) instead of a
// scrolling row list. Arrow keys jump to the nearest node in that direction;
// mouse/touch clicks select a node directly.
function Window_SkillTreeNodes() {
    this.initialize.apply(this, arguments);
}
Window_SkillTreeNodes.prototype = Object.create(Window_Selectable.prototype);
Window_SkillTreeNodes.prototype.constructor = Window_SkillTreeNodes;

Window_SkillTreeNodes.prototype.initialize = function(x, y, w, h) {
    this._actor = null;
    this._nodes = [];
    this._infoWindow = null;
    this._gateSprites = {}; // node.id -> Sprite, for image nodes (drawn as
                             // real sprites, parented to the info window
                             // under its text, so they aren't clipped by the
                             // tree window's content mask like a blt'd icon
                             // would be, and stay visible behind the
                             // description text)
    this._gateGlowSprites = {}; // node.id -> Sprite, pulsing white circle
                                 // shown over the gate image while hovered
    Window_Selectable.prototype.initialize.call(this, x, y, w, h);
    this.refresh();
};

Window_SkillTreeNodes.prototype.setInfoWindow = function(infoWindow) {
    this._infoWindow = infoWindow;
    // Rebuild so the gate sprites get re-created inside the info window
    // (they were first created before it existed, parented to this window).
    this.refresh();
    this.updateInfoWindow();
};

// Parents a gate/glow sprite to the info window (just under its text layer)
// when one is attached, otherwise falls back to this window.
Window_SkillTreeNodes.prototype.addGateChild = function(sprite) {
    if (this._infoWindow) {
        this._infoWindow.addUnderText(sprite);
    } else {
        this.addChild(sprite);
    }
};

// Converts a position in this window's local space into the local space of
// whichever window the gate sprites actually live in.
Window_SkillTreeNodes.prototype.gateParentOffsetX = function() {
    return this._infoWindow ? this.x - this._infoWindow.x : 0;
};
Window_SkillTreeNodes.prototype.gateParentOffsetY = function() {
    return this._infoWindow ? this.y - this._infoWindow.y : 0;
};

Window_SkillTreeNodes.prototype.setActor = function(actor) {
    if (this._actor === actor) return;
    this._actor = actor;
    this._nodes = Goy.SkillTree.data[actor.actorId()] || [];
    this.refresh();
    this.select(this.firstHoverableIndex());
};

// A node under an unlifted gate (gatedBy points at a still-locked node)
// cannot be hovered/selected until that gate is unlocked.
Window_SkillTreeNodes.prototype.isNodeHoverable = function(node) {
    if (!node) return false;
    if (!node.gatedBy) return true;
    return this._actor && this._actor.skillTreeIsUnlocked(node.gatedBy);
};

Window_SkillTreeNodes.prototype.firstHoverableIndex = function() {
    for (var i = 0; i < this._nodes.length; i++) {
        if (this.isNodeHoverable(this._nodes[i])) return i;
    }
    return -1;
};

Window_SkillTreeNodes.prototype.maxItems = function() {
    return this._nodes.length;
};

Window_SkillTreeNodes.prototype.currentNode = function() {
    return this._nodes[this.index()];
};

// Free-form layout: each node's screen position comes from its own x/y
// grid coordinates rather than row/column math, so this replaces the
// default itemRect entirely. Y is centered vertically in the window so
// branches can go both above (negative y) and below (positive y) a root.
Window_SkillTreeNodes.prototype.itemRect = function(index) {
    var rect = new Rectangle(0, 0, 0, 0);
    var node = this._nodes[index];
    if (!node) return rect;
    var size = Goy.SkillTree.nodeSize;
    rect.width = size;
    rect.height = size;
    rect.x = Goy.SkillTree.originX + node.x * Goy.SkillTree.gridX;
    rect.y = this.originY() + node.y * Goy.SkillTree.gridY - size / 2;
    return rect;
};

// Vertical center of the window's content area - where node.y = 0 sits.
Window_SkillTreeNodes.prototype.originY = function() {
    return Math.floor(this.contentsHeight() / 2);
};

// The tree is meant to fit in the window without scrolling for now, so skip
// the default scroll-into-view math (it assumes a regular row/column grid).
Window_SkillTreeNodes.prototype.ensureCursorVisible = function() {};

Window_SkillTreeNodes.prototype.refresh = function() {
    this.clearGateSprites();
    this.createContents();
    this.drawAllItems();
};

// Removes any leftover gate-image sprites from a previous refresh/actor
// (drawItem recreates whichever ones are still needed). Sprites may live in
// the info window rather than this one, so remove from whatever parent they
// currently have.
Window_SkillTreeNodes.prototype.clearGateSprites = function() {
    for (var key in this._gateSprites) {
        if (this._gateSprites.hasOwnProperty(key)) {
            var s = this._gateSprites[key];
            if (s.parent) s.parent.removeChild(s);
        }
    }
    this._gateSprites = {};
    for (var gkey in this._gateGlowSprites) {
        if (this._gateGlowSprites.hasOwnProperty(gkey)) {
            var g = this._gateGlowSprites[gkey];
            if (g.parent) g.parent.removeChild(g);
        }
    }
    this._gateGlowSprites = {};
};

// Draw every node every time (bypasses the default topIndex/bottomIndex
// windowing, which also assumes a regular grid). Connector lines are drawn
// first so node icons render on top of them.
Window_SkillTreeNodes.prototype.drawAllItems = function() {
    this.drawConnectors();
    for (var i = 0; i < this._nodes.length; i++) {
        this.drawItem(i);
    }
};

// Draws a line from each node to every node listed in its "requires", so
// branching/parallel lines are visually readable instead of just a
// scattered set of icons. Lines to an already-unlocked prerequisite are
// drawn brighter than lines to a locked one.
Window_SkillTreeNodes.prototype.drawConnectors = function() {
    for (var i = 0; i < this._nodes.length; i++) {
        var node = this._nodes[i];
        if (!node.requires) continue;
        var toRect = this.itemRect(i);
        var toIsGate = !!Goy.SkillTree.nodeImage(node);
        for (var j = 0; j < node.requires.length; j++) {
            var reqIndex = this.nodeIndexById(node.requires[j]);
            if (reqIndex < 0) continue;
            var fromNode = this._nodes[reqIndex];
            // Gates use their own picture/glow instead of a normal node
            // icon, so they never get a connector line drawn to or from
            // them - skip if either end of this connector is a gate.
            if (toIsGate || Goy.SkillTree.nodeImage(fromNode)) continue;
            var fromRect = this.itemRect(reqIndex);
            var unlocked = this._actor.skillTreeIsUnlocked(node.requires[j]);
            this.drawConnectorLine(fromRect, toRect, unlocked);
        }
    }
    this.contents._setDirty();
};

Window_SkillTreeNodes.prototype.nodeIndexById = function(id) {
    for (var i = 0; i < this._nodes.length; i++) {
        if (this._nodes[i].id === id) return i;
    }
    return -1;
};

Window_SkillTreeNodes.prototype.drawConnectorLine = function(fromRect, toRect, unlocked) {
    var ctx = this.contents._context;
    var x1 = fromRect.x + fromRect.width / 2;
    var y1 = fromRect.y + fromRect.height / 2;
    var x2 = toRect.x + toRect.width / 2;
    var y2 = toRect.y + toRect.height / 2;
    ctx.save();
    ctx.strokeStyle = unlocked ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.3)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
};

// Creates (or reuses) a real Sprite for a gate/image node's picture,
// centered on its node slot with anchor 0.5. It's parented to the info
// window (just under that window's text layer) when available, so any part
// of the picture that overlaps the description box stays visible behind the
// description text instead of being covered by the info window.
Window_SkillTreeNodes.prototype.gateSprite = function(node, image) {
    var sprite = this._gateSprites[node.id];
    if (!sprite) {
        sprite = new Sprite();
        sprite.bitmap = ImageManager.loadPicture(image);
        sprite.anchor.x = 0.5;
        sprite.anchor.y = 0.5;
        this._gateSprites[node.id] = sprite;
        this.addGateChild(sprite);
    }
    return sprite;
};

// Creates (or reuses) the pulsing white circle sprite shown over a gate
// image's center while the cursor is hovering that node.
Window_SkillTreeNodes.prototype.gateGlowSprite = function(node) {
    var sprite = this._gateGlowSprites[node.id];
    if (!sprite) {
        var d = Goy.SkillTree.nodeSize;
        var bitmap = new Bitmap(d, d);
        bitmap.drawCircle(d / 2, d / 2, d / 2, "#ffffff");
        sprite = new Sprite(bitmap);
        sprite.anchor.x = 0.5;
        sprite.anchor.y = 0.5;
        sprite.blendMode = Graphics.BLEND_ADD;
        sprite.visible = false;
        // Fixed size of the glow circle - only opacity pulses, not scale.
        // >>> TO MAKE IT BIGGER/SMALLER, EDIT THIS ONE NUMBER: <<<
        sprite.scale.x = sprite.scale.y = Goy.SkillTree.gateGlowScale;
        this._gateGlowSprites[node.id] = sprite;
        this.addGateChild(sprite);
    }
    return sprite;
};

// Animates the hover-glow on gate nodes each frame. Runs off Graphics
// frameCount so it keeps pulsing smoothly without needing a full refresh.
Window_SkillTreeNodes.prototype.updateGateGlow = function() {
    var hoveredNode = this.currentNode();
    for (var id in this._gateGlowSprites) {
        if (!this._gateGlowSprites.hasOwnProperty(id)) continue;
        var glow = this._gateGlowSprites[id];
        var imgSprite = this._gateSprites[id];
        var isHovered = hoveredNode && hoveredNode.id === id && this.active;
        var showGlow = isHovered && imgSprite && imgSprite.visible;
        glow.visible = showGlow;
        if (showGlow) {
            glow.x = imgSprite.x;
            glow.y = imgSprite.y;
            var t = Graphics.frameCount % 60 / 60; // 1 second pulse cycle
            var wave = Math.sin(t * Math.PI * 2) * 0.5 + 0.5; // 0..1
            glow.opacity = 60 + wave * 150; // opacity-only pulse, scale stays fixed
        }
    }
};

Window_SkillTreeNodes.prototype.update = function() {
    Window_Selectable.prototype.update.call(this);
    this.updateGateGlow();
};

Window_SkillTreeNodes.prototype.drawItem = function(index) {
    var node = this._nodes[index];
    var rect = this.itemRect(index);
    var actor = this._actor;
    var unlocked = actor.skillTreeIsUnlocked(node.id);
    var canUnlock = actor.skillTreeCanUnlock(node);

    // Only nodes actually purchased/unlocked are fully opaque - a node
    // whose requirements are all met but hasn't been bought yet (canUnlock)
    // stays translucent like any other locked node.
    this.changePaintOpacity(unlocked);
    var image = Goy.SkillTree.nodeImage(node);
    if (image) {
        // Rendered as a real sprite (not blt'd into contents) so it isn't
        // clipped by the window's content mask, and always drawn at full
        // opacity regardless of lock state. Disappears once unlocked.
        // Its parent is the info window when attached, so the position is
        // converted from this window's space into the parent's space.
        var sprite = this.gateSprite(node, image);
        var bitmap = sprite.bitmap;
        this.gateGlowSprite(node); // ensure glow sprite exists for hover updates
        if (bitmap.isReady()) {
            sprite.x = this.padding + rect.x + rect.width / 2 + this.gateParentOffsetX();
            sprite.y = this.padding + rect.y + rect.height / 2 + this.gateParentOffsetY() + Goy.SkillTree.gateOffsetY;
            sprite.visible = !unlocked;
            sprite.opacity = 255;
        } else {
            sprite.visible = false;
            bitmap.addLoadListener(this.refresh.bind(this));
        }
        this.changePaintOpacity(true);
    } else {
        this.drawIcon(Goy.SkillTree.nodeIcon(node), rect.x + (rect.width - 32) / 2, rect.y + (rect.height - 32) / 2);
    }
    this.changePaintOpacity(true);
};

// ---- Cursor movement between free-positioned nodes ---------------------------
// Overrides the default grid-based cursorUp/Down/Left/Right (which assume
// maxCols() rows/columns) with "closest node roughly in that direction".
Window_SkillTreeNodes.prototype.cursorDirection = function(dx, dy) {
    var current = this._nodes[this.index()];
    if (!current) return;
    var best = -1;
    var bestScore = Infinity;
    for (var i = 0; i < this._nodes.length; i++) {
        if (i === this.index()) continue;
        var n = this._nodes[i];
        if (!this.isNodeHoverable(n)) continue;
        var ddx = n.x - current.x;
        var ddy = n.y - current.y;
        if (dx !== 0 && (ddx === 0 || (ddx > 0) !== (dx > 0))) continue;
        if (dy !== 0 && (ddy === 0 || (ddy > 0) !== (dy > 0))) continue;
        var score = ddx * ddx + ddy * ddy;
        if (score < bestScore) {
            bestScore = score;
            best = i;
        }
    }
    if (best >= 0) {
        SoundManager.playCursor();
        this.select(best);
    }
};

Window_SkillTreeNodes.prototype.cursorDown = function(wrap) { this.cursorDirection(0, 1); };
Window_SkillTreeNodes.prototype.cursorUp = function(wrap) { this.cursorDirection(0, -1); };
Window_SkillTreeNodes.prototype.cursorRight = function(wrap) { this.cursorDirection(1, 0); };
Window_SkillTreeNodes.prototype.cursorLeft = function(wrap) { this.cursorDirection(-1, 0); };

// Keep the info window (hover box) in sync with the current selection, and
// refuse to select a node that's still behind an unlifted gate (blocks
// mouse/touch clicks on it too, not just keyboard navigation).
var Goy_WindowSkillTreeNodes_select = Window_SkillTreeNodes.prototype.select;
Window_SkillTreeNodes.prototype.select = function(index) {
    var node = this._nodes[index];
    if (node && !this.isNodeHoverable(node)) return;
    Goy_WindowSkillTreeNodes_select.call(this, index);
    this.updateInfoWindow();
};

Window_SkillTreeNodes.prototype.updateInfoWindow = function() {
    if (this._infoWindow) {
        this._infoWindow.setData(this._actor, this.currentNode());
    }
};

// ---- Window_SkillTreeInfo (hover/info box) -----------------------------------
// Shows details for whichever node is currently selected/hovered.
function Window_SkillTreeInfo() {
    this.initialize.apply(this, arguments);
}
Window_SkillTreeInfo.prototype = Object.create(Window_Base.prototype);
Window_SkillTreeInfo.prototype.constructor = Window_SkillTreeInfo;

Window_SkillTreeInfo.prototype.initialize = function(x, y, w, h) {
    Window_Base.prototype.initialize.call(this, x, y, w, h);
    this._actor = null;
    this._node = null;
    this.refresh();
};

// Lets another window park a sprite inside this one, drawn above this
// window's background/frame but BELOW its text (contents) layer. Used for
// gate pictures so they show through behind the description text.
Window_SkillTreeInfo.prototype.addUnderText = function(sprite) {
    // Preferred spot: inside the window's skin container, between the
    // background and the frame/border, so the border draws OVER the gate
    // picture as well as the text.
    var container = this._windowSpriteContainer;
    if (container && this._windowFrameSprite) {
        var fIdx = container.children.indexOf(this._windowFrameSprite);
        if (fIdx >= 0) {
            container.addChildAt(sprite, fIdx);
            return;
        }
    }
    // Fallback: just under the text layer.
    var idx = this.children.indexOf(this._windowContentsSprite);
    if (idx < 0) idx = this.children.length;
    this.addChildAt(sprite, idx);
};

Window_SkillTreeInfo.prototype.setData = function(actor, node) {
    if (this._actor === actor && this._node === node) return;
    this._actor = actor;
    this._node = node;
    this.refresh();
};

Window_SkillTreeInfo.prototype.refresh = function() {
    this.contents.clear();
    var node = this._node;
    if (!node) {
        this.changeTextColor(this.textColor(8));
        this.drawText("Hover a node to see its details.", 0, 0, this.contentsWidth());
        this.resetTextColor();
        return;
    }

    this.drawIcon(Goy.SkillTree.nodeIcon(node), 0, 4);
    this.drawText(Goy.SkillTree.nodeName(node), 40, 0, this.contentsWidth() - 40);

    var actor = this._actor;
    var unlocked = actor && actor.skillTreeIsUnlocked(node.id);
    var status = "Cost: " + node.cost + " SP";
    if (node.gateItemId && $dataItems[node.gateItemId]) {
        status += "  +  " + $dataItems[node.gateItemId].name + " x1";
    }
    if (unlocked) status = "Unlocked";
    this.changeTextColor(this.textColor(unlocked ? 24 : 0));
    this.drawText(status, 40, this.lineHeight(), this.contentsWidth() - 40);
    this.resetTextColor();

    var desc = Goy.SkillTree.nodeDesc(node);
    if (desc) {
        this.drawTextEx(desc, 0, this.lineHeight() * 2, this.contentsWidth());
    }
};

Goy.SkillTree.Scene_SkillTree = Scene_SkillTree;

// ---- Open with the "P" key while on the map ---------------------------------
// Maps the physical P key (keycode 80) to a new input symbol, then checks for
// it every frame while the player is walking around on the map.
Input.keyMapper[80] = "goySkillTree";

var Goy_SceneMap_updateCallMenu = Scene_Map.prototype.updateCallMenu;
Scene_Map.prototype.updateCallMenu = function() {
    Goy_SceneMap_updateCallMenu.call(this);
    if (!SceneManager.isSceneChanging() && $gameParty.members().length > 0) {
        if (Input.isTriggered("goySkillTree")) {
            SoundManager.playOk();
            SceneManager.push(Scene_SkillTree);
        }
    }
};