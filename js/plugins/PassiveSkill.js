//=============================================================================
// PassiveSkillBoost.js
//=============================================================================

var Imported = Imported || {};
Imported.PassiveSkillBoost = true;

/*:
 * @plugindesc (v1.0) Gir en karakter en boost-state automatisk hvis den eier
 * en bestemt skill OG er påvirket av en bestemt betingelse-state.
 * @author Goy
 *
 * @help
 * ============================================================================
 * PassiveSkillBoost.js
 * ============================================================================
 * Legg til denne notetagen i noteboxen til en SKILL (Database > Skills):
 *
 *   <passiveBoost: conditionStateId, boostStateId>
 *
 * Eksempel:
 *   <passiveBoost: 5, 12>
 *
 * Dette betyr: Hvis karakteren EIER denne skillen (har lært den) OG er
 * påvirket av state med ID 5 ("Bleeding"), vil state med ID 12
 * ("Blødningsboost") automatisk legges på karakteren. Fjernes automatisk
 * igjen når en av betingelsene ikke lenger er sanne.
 *
 * Du kan legge denne notetagen på så mange forskjellige skills du vil,
 * med forskjellige ID-kombinasjoner - ingen kode må endres.
 *
 * En skill kan også ha flere <passiveBoost> notetags samtidig, hver på
 * sin egen linje, hvis du vil at én skill skal trigge flere boosts.
 *
 * Sjekken kjører automatisk hver frame, både på kartet og i kamp.
 *
 * ============================================================================
 * No plugin commands.
 * ============================================================================
 */

(function() {

    //-------------------------------------------------------------------
    // Parse notetags fra alle skills én gang ved oppstart
    //-------------------------------------------------------------------
    var _passiveBoostData = {}; // skillId -> [[condStateId, boostStateId], ...]

    function parsePassiveBoostNotetags() {
        for (var i = 1; i < $dataSkills.length; i++) {
            var skill = $dataSkills[i];
            if (!skill) continue;
            var note = skill.note;
            if (!note) continue;
            var regex = /<passiveBoost:\s*(\d+)\s*,\s*(\d+)\s*>/gi;
            var match;
            var entries = [];
            while ((match = regex.exec(note)) !== null) {
                entries.push([Number(match[1]), Number(match[2])]);
            }
            if (entries.length > 0) {
                _passiveBoostData[i] = entries;
            }
        }
    }

    var _DataManager_isDatabaseLoaded = DataManager.isDatabaseLoaded;
    DataManager.isDatabaseLoaded = function() {
        var loaded = _DataManager_isDatabaseLoaded.call(this);
        if (loaded && !this._passiveBoostParsed) {
            parsePassiveBoostNotetags();
            this._passiveBoostParsed = true;
        }
        return loaded;
    };

    //-------------------------------------------------------------------
    // Game_Actor - sjekk og oppdater passive boosts
    //-------------------------------------------------------------------
    Game_Actor.prototype.updatePassiveBoosts = function() {
        var learnedSkills = this._skills || [];
        // Samle alle boost-states som SKAL være aktive akkurat nå
        var shouldHave = {};
        for (var i = 0; i < learnedSkills.length; i++) {
            var skillId = learnedSkills[i];
            var entries = _passiveBoostData[skillId];
            if (!entries) continue;
            for (var j = 0; j < entries.length; j++) {
                var condStateId = entries[j][0];
                var boostStateId = entries[j][1];
                if (this.isStateAffected(condStateId)) {
                    shouldHave[boostStateId] = true;
                }
            }
        }
        // Samle alle boost-states som er MULIGE mål (fra alle lærte skills)
        // slik at vi vet hvilke vi eventuelt skal fjerne.
        var allPossibleBoosts = {};
        for (var i = 0; i < learnedSkills.length; i++) {
            var entries = _passiveBoostData[learnedSkills[i]];
            if (!entries) continue;
            for (var j = 0; j < entries.length; j++) {
                allPossibleBoosts[entries[j][1]] = true;
            }
        }
        // Legg til de som mangler
        for (var stateId in shouldHave) {
            stateId = Number(stateId);
            if (!this.isStateAffected(stateId)) {
                this.addState(stateId);
            }
        }
        // Fjern de som ikke lenger skal være aktive
        for (var stateId in allPossibleBoosts) {
            stateId = Number(stateId);
            if (!shouldHave[stateId] && this.isStateAffected(stateId)) {
                this.removeState(stateId);
            }
        }
    };

    //-------------------------------------------------------------------
    // Kjør sjekken hver frame, for alle party-medlemmer
    //-------------------------------------------------------------------
    var _Scene_Map_update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _Scene_Map_update.call(this);
        updateAllPassiveBoosts();
    };

    var _Scene_Battle_update = Scene_Battle.prototype.update;
    Scene_Battle.prototype.update = function() {
        _Scene_Battle_update.call(this);
        updateAllPassiveBoosts();
    };

    function updateAllPassiveBoosts() {
        if (!$gameParty) return;
        $gameParty.members().forEach(function(actor) {
            actor.updatePassiveBoosts();
        });
    }

})();