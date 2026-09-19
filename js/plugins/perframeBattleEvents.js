"use strict";
/*:
 * @plugindesc Scene_Battle per-frame events
 * @author agold404
 * @help this plugin makes a troop event page become per-frame updating,
 * which means: Even during a player input (action selection), the corresponding event page will be running.
 * 
 * use:
 * in troop event page, comment first line: (at-sign)PERFRAME
 * 
 * This plugin can be renamed as you want.
 */

(()=>{ let k,r,t;

{ const p=Scene_Battle.prototype;
t=['updatePerframeEvents','isPerframeEventList',];

k=t[1];
r=p[k]; (p[k]=function f(cmds){
	// shouldn't return 'undefined'
	let rtv=false;
	for(let c=0;c!==cmds.length;++c){
		if(cmds[c].code===108 && cmds[c].parameters[0]==="@PERFRAME"){
			rtv=true;
			break;
		}
	}
	return rtv;
}).ori=r;
k=t[0];
r=p[k]; (p[k]=function f(){
	const rtv=f.ori&&f.ori.apply(this,arguments);
	if(!this._perframe){
		this._perframe=[];
		this._perframeIds=[];
		for(let p=0,pgs=$gameTroop.troop().pages;p!==pgs.length;++p){
			let perframe=false;
			if(pgs[p].perframe===undefined) pgs[p].perframe=this[f.tbl[1]](pgs[p].list);
			if(pgs[p].perframe) this._perframeIds.push(p);
		}
		for(let x=0,arr=this._perframeIds;x!==arr.length;++x) this._perframe.push(new Game_Interpreter);
	}
	for(let x=0,arr=this._perframe;x!==arr.length;++x){
		if(arr[x].isRunning()) arr[x].update();
		else if(BattleManager._perframeEnabled) arr[x].setup($gameTroop.troop().pages[arr[x]._pageId=this._perframeIds[x]].list);
	}
	return rtv;
}).ori=r;
p[k].tbl=t;

k='update';
r=p[k]; (p[k]=function f(){
	const rtv=f.ori.apply(this,arguments);
	this[f.tbl[0]]();
	return rtv;
}).ori=r;
p[k].tbl=t;

t=undefined;
}

{ const p=BattleManager;
k='startBattle';
r=p[k]; (p[k]=function f(){
	this._result=undefined;
	const rtv=f.ori.apply(this,arguments);
	this._perframeEnabled=true;
	return rtv;
}).ori=r;
k='endBattle';
r=p[k]; (p[k]=function f(){
	const rtv=f.ori.apply(this,arguments);
	this._perframeEnabled=false;
	this._result=arguments[0];
	if(this._perframe){ let someRunning=false; do{ for(let x=0,arr=this._perframe;x!==arr.length;++x){
		if(arr[x].isRunning()){ arr[x].update(); someRunning=true; }
	} }while(someRunning); }
	return rtv;
}).ori=r;
}

})();
