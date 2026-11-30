(()=>{'use strict';
const tag=document.currentScript, app=tag?.getAttribute('data-app');
const scenes={
 'ready-set':{zone:'BASE_CAMP',src:'./assets/world/TAKY_world_atlas_v1_CANDIDATE.webp'},
 'hide-seek':{zone:'FOREST_WATERFALL',src:'./assets/world/hide_seek_forest_asset.png'},
 'snap-pop':{zone:'BEACH_PIER',src:'./assets/world/snap_pop_beach_asset.png'}
};
if(!Object.prototype.hasOwnProperty.call(scenes,app))return;
const scene=scenes[app],state={version:'2026-11-13-candidate-v1',worldId:'TAKY_SHARED_ISLAND',appId:app,zone:scene.zone,source:scene.src,status:'NOT_CHECKED',preview:false};
window.TAKY_WORLD_FAMILY_CANDIDATE=state;
const qs=new URLSearchParams(window.location.search),isReadyPreview=app==='ready-set'&&qs.get('taky_world_preview')==='1';
if(isReadyPreview){document.documentElement.classList.add('takyWorldPreview');state.preview=true}
const checkSource=()=>{const img=new Image();img.onload=()=>{state.status='ASSET_LOADED';document.documentElement.dataset.takyWorldAsset='loaded'};img.onerror=()=>{state.status='ASSET_ERROR';document.documentElement.dataset.takyWorldAsset='error'};img.src=scene.src};
if(app==='ready-set'){if(isReadyPreview)checkSource();return}
const bind=()=>{
 if(app==='snap-pop'){const img=document.querySelector('.mapWorld img.scene');if(img){img.src=scene.src;img.dataset.takyWorldId=state.worldId;img.dataset.takyZone=scene.zone}}
 else if(app==='hide-seek'){document.documentElement.dataset.takyWorldId=state.worldId;document.documentElement.dataset.takyZone=scene.zone}
 checkSource();
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();