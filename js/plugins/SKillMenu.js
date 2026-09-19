//=============================================================================
// RearrangeSkillMenu.js
//=============================================================================

/*:
 * @plugindesc Rearranges the Skill Menu: big actor image top-left, skill list on the right, description at the bottom.
 * @author Goy
 *
 * @param Actor Window Width
 * @desc Width of the actor image window (top-left).
 * @type number
 * @default 350
 *
 * @param Actor Window Height
 * @desc Preferred height of the actor image window. It will be
 * automatically shrunk if it doesn't fit above the description window.
 * @type number
 * @default 500
 *
 * @param Category Window Height
 * @desc Height of the skill-type (category) window at the top right.
 * This is also what creates the empty space above the skill list.
 * @type number
 * @default 72
 *
 * @param Help Window Lines
 * @desc Number of text lines for the description window at the bottom.
 * @type number
 * @default 2
 *
 * @help
 * ============================================================================
 * RearrangeSkillMenu.js
 * ============================================================================
 * Changes the default Skill Scene layout to:
 *
 *   +--------------------+-----------------------+
 *   |                    |   category window     |
 *   |                    +-----------------------+
 *   |     actor image    |                        |
 *   |     (350 x 500)    |      skill list        |
 *   |                    |                        |
 *   +--------------------+-----------------------+
 *   |              description (help)             |
 *   +----------------------------------------------+
 *
 * - The actor image window sits top-left and is bigger than default.
 * - The skill category window sits top-right, and its height is what
 *   leaves a bit of empty space above the skill list.
 * - The skill list fills the rest of the right side.
 * - The description window is pinned to the bottom, full width.
 *
 * The actor image window will first look for a custom portrait in
 * img/faces/ named "Actor_<actorId>Profile" (e.g. Actor1Profile.png
 * for actor ID 1). If that file isn't found, it falls back to the
 * actor's normal face graphic, stretched to fill the window.
 *
 * No plugin commands. Just place this plugin in your list and turn it on.
 * ============================================================================
 */

(function() {

    var params = PluginManager.parameters('RearrangeSkillMenu');
    var actorWinWidth   = Number(params['Actor Window Width']   || 350);
    var actorWinHeightP = Number(params['Actor Window Height']  || 500);
    var categoryWinHeight = Number(params['Category Window Height'] || 72);
    var helpLines = Number(params['Help Window Lines'] || 2);

    //--------------------------------------------------------------------
    // Scene_Skill
    //--------------------------------------------------------------------

    // Description window -> bottom, full width
    Scene_Skill.prototype.createHelpWindow = function() {
        this._helpWindow = new Window_Help(helpLines);
        this._helpWindow.x = 0;
        this._helpWindow.width = Graphics.boxWidth;
        this._helpWindow.y = Graphics.boxHeight - this._helpWindow.height;
        this.addWindow(this._helpWindow);
    };

    // Actor image window -> top-left, big, right above the description
    Scene_Skill.prototype.createStatusWindow = function() {
        var wx = 0;
        var wy = 0;
        var ww = actorWinWidth;
        // Never overlap the help window: shrink automatically if needed.
        var wh = Math.min(actorWinHeightP, Graphics.boxHeight - this._helpWindow.height);
        this._statusWindow = new Window_SkillStatus(wx, wy, ww, wh);
        this.addWindow(this._statusWindow);
    };

    // Category window -> top-right, small, creates the empty space above the list
    Scene_Skill.prototype.createSkillTypeWindow = function() {
        var wx = actorWinWidth;
        var wy = 0;
        var ww = Graphics.boxWidth - actorWinWidth;
        var wh = categoryWinHeight;
        this._skillTypeWindow = new Window_SkillType(wx, wy, ww, wh);
        this._skillTypeWindow.setHelpWindow(this._helpWindow);
        this._skillTypeWindow.setHandler('skill',    this.commandSkill.bind(this));
        this._skillTypeWindow.setHandler('cancel',   this.popScene.bind(this));
        this._skillTypeWindow.setHandler('pagedown', this.nextActor.bind(this));
        this._skillTypeWindow.setHandler('pageup',   this.previousActor.bind(this));
        this.addWindow(this._skillTypeWindow);
    };

    // Skill list -> right side, below the category window, down to the actor
    // window's bottom edge (which sits right above the description)
    Scene_Skill.prototype.createItemWindow = function() {
        var wx = actorWinWidth;
        var wy = this._skillTypeWindow.y + this._skillTypeWindow.height;
        var ww = Graphics.boxWidth - actorWinWidth;
        var wh = this._statusWindow.height - this._skillTypeWindow.height;
        this._itemWindow = new Window_SkillList(wx, wy, ww, wh);
        this._itemWindow.setHelpWindow(this._helpWindow);
        this._itemWindow.setHandler('ok',     this.onItemOk.bind(this));
        this._itemWindow.setHandler('cancel', this.onItemCancel.bind(this));
        this._skillTypeWindow.setSkillWindow(this._itemWindow);
        this.addWindow(this._itemWindow);
    };

    //--------------------------------------------------------------------
    // Window_SkillStatus - draw a bigger actor image filling the window
    //
    // Looks for a custom portrait in img/faces/ named:
    //   Actor_<actorId>Profile   (e.g. Actor1Profile.png for actor ID 1)
    // If that file doesn't exist, it falls back to the actor's normal
    // face graphic (set in the database).
    //--------------------------------------------------------------------

    Window_SkillStatus.prototype.refresh = function() {
        this.contents.clear();
        if (!this._actor) return;
        var w = this.contentsWidth();
        var h = this.contentsHeight();
        var filename = 'Actor' + this._actor.actorId() + 'Profile';
        var bitmap = ImageManager.loadFace(filename);
        if (!bitmap) {
            this.drawActorFace(this._actor, 0, 0, w, h);
        } else if (bitmap.width > 0) {
            this.contents.blt(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, w, h);
        } else if (bitmap.isReady()) {
            // Finished loading but the file doesn't exist (or is empty) -> fallback
            this.drawActorFace(this._actor, 0, 0, w, h);
        } else {
            // Still loading -> show the face for now, redraw once the picture is ready
            this.drawActorFace(this._actor, 0, 0, w, h);
            bitmap.addLoadListener(this.refresh.bind(this));
        }
    };

})();
//=============================================================================
// HidePassiveInBattle.js
//=============================================================================
var Imported = Imported || {};
Imported.HidePassiveInBattle = true;

(function() {
    var PASSIVE_STYPE_ID = 2; // <-- set this to your "Passive" skill type ID

    var _Window_BattleSkill_makeItemList = Window_BattleSkill.prototype.makeItemList;
    Window_BattleSkill.prototype.makeItemList = function() {
        _Window_BattleSkill_makeItemList.call(this);
        this._data = this._data.filter(function(item) {
            return !item || item.stypeId !== PASSIVE_STYPE_ID;
        });
    };
})();