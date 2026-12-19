import {useEffect,useRef,useState} from "react";
import {Navigation,ExternalLink,LocateFixed,Loader2} from "lucide-react";
import "leaflet/dist/leaflet.css";
import type {Map as CarteLeaflet,LatLngTuple} from "leaflet";

type Trajet={km:number;min:number|null;exact:boolean};
const TUILES="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const ATTRIBUTION='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';
export const lienItineraire=(lat:number,lng:number)=>`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
function distanceKm(a:LatLngTuple,b:LatLngTuple){const R=6371,r=(x:number)=>x*Math.PI/180,dl=r(b[0]-a[0]),dg=r(b[1]-a[1]);const h=Math.sin(dl/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h));}

/**
 * Carte de l'atelier (fond sombre CARTO, données OpenStreetMap) avec un repère animé.
 * « Itinéraire » localise le client et trace le chemin routier (service OSRM), ou à défaut une ligne directe.
 */
export function CarteAtelier({lat,lng,nom,adresse,hauteur=220,itineraire=true}:{lat:number;lng:number;nom:string;adresse?:string|null;hauteur?:number;itineraire?:boolean}){
 const div=useRef<HTMLDivElement>(null),carte=useRef<CarteLeaflet|null>(null),L=useRef<typeof import("leaflet")|null>(null),trace=useRef<import("leaflet").Layer[]>([]);
 const [trajet,setTrajet]=useState<Trajet|null>(null),[busy,setBusy]=useState(false),[erreur,setErreur]=useState("");
 useEffect(()=>{let fini=false;
  void import("leaflet").then(mod=>{const Lf=(mod as unknown as {default?:typeof import("leaflet")}).default??mod;if(fini||!div.current)return;L.current=Lf;
   const m=Lf.map(div.current,{zoomControl:false,attributionControl:true,scrollWheelZoom:false}).setView([lat,lng],15);
   Lf.tileLayer(TUILES,{attribution:ATTRIBUTION,subdomains:"abcd",maxZoom:19}).addTo(m);
   const icone=Lf.divIcon({className:"",iconSize:[44,54],iconAnchor:[22,52],html:`<div style="position:relative;width:44px;height:54px"><span style="position:absolute;left:8px;top:8px;width:28px;height:28px;border-radius:999px;background:var(--primary,#ff8a3d);opacity:.45" class="animate-route-onde"></span><svg viewBox="0 0 44 54" width="44" height="54" style="position:relative;filter:drop-shadow(0 6px 10px rgba(0,0,0,.6))"><path d="M22 52C22 52 40 33 40 21A18 18 0 1 0 4 21c0 12 18 31 18 31z" fill="var(--primary,#ff8a3d)" stroke="#111827" stroke-width="2"/><circle cx="22" cy="21" r="7" fill="#111827"/></svg></div>`});
   Lf.marker([lat,lng],{icon:icone,title:nom}).addTo(m).bindPopup(`<b>${nom.replace(/[<>&]/g,"")}</b>${adresse?"<br>"+adresse.replace(/[<>&]/g,""):""}`);
   carte.current=m;setTimeout(()=>m.invalidateSize(),150);
  });
  return ()=>{fini=true;carte.current?.remove();carte.current=null;};
 },[lat,lng,nom,adresse]);

 function tracer(){
  const Lf=L.current,m=carte.current;if(!Lf||!m)return;setErreur("");
  const or=(div.current&&getComputedStyle(div.current).getPropertyValue("--primary").trim())||"#ff8a3d";
  if(!navigator.geolocation){setErreur("La localisation n'est pas disponible sur cet appareil.");return;}
  setBusy(true);
  navigator.geolocation.getCurrentPosition(async pos=>{
   const moi:LatLngTuple=[pos.coords.latitude,pos.coords.longitude],dest:LatLngTuple=[lat,lng];
   trace.current.forEach(l=>m.removeLayer(l));trace.current=[];
   const point=Lf.circleMarker(moi,{radius:8,color:"#fff",weight:3,fillColor:"#3b82f6",fillOpacity:1}).addTo(m).bindTooltip("Vous êtes ici");
   trace.current.push(point);
   try{
    const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${moi[1]},${moi[0]};${lng},${lat}?overview=full&geometries=geojson`,{signal:AbortSignal.timeout(9000)});
    const j=await r.json() as {routes?:{distance:number;duration:number;geometry:{coordinates:[number,number][]}}[]};
    const route=j.routes?.[0];if(!route)throw Error("pas de route");
    const pts=route.geometry.coordinates.map(([x,y])=>[y,x] as LatLngTuple);
    trace.current.push(Lf.polyline(pts,{color:"#000",weight:9,opacity:.35}).addTo(m),Lf.polyline(pts,{color:or,weight:5,opacity:.95,lineCap:"round"}).addTo(m));
    m.fitBounds(Lf.latLngBounds(pts),{padding:[36,36]});
    setTrajet({km:route.distance/1000,min:Math.round(route.duration/60),exact:true});
   }catch{
    trace.current.push(Lf.polyline([moi,dest],{color:or,weight:4,dashArray:"8 10"}).addTo(m));
    m.fitBounds(Lf.latLngBounds([moi,dest]),{padding:[36,36]});
    setTrajet({km:distanceKm(moi,dest),min:null,exact:false});
   }finally{setBusy(false);}
  },()=>{setBusy(false);setErreur("Autorisez la localisation pour voir le chemin jusqu'à l'atelier.");},{enableHighAccuracy:true,timeout:12000});
 }

 return <div className="space-y-2">
  <div className="relative overflow-hidden rounded-3xl border border-white/10 shadow-[0_14px_40px_-16px_rgba(0,0,0,.8)]">
   <div ref={div} style={{height:hauteur}} className="w-full bg-[#0a0908] [&_.leaflet-control-attribution]:!bg-black/50 [&_.leaflet-control-attribution]:!text-[9px] [&_.leaflet-control-attribution]:!text-white/60 [&_.leaflet-control-attribution_a]:!text-white/70"/>
   {trajet&&<div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-2xl bg-black/70 px-3 py-2 text-white backdrop-blur"><p className="text-lg font-bold leading-none">{trajet.km<1?Math.round(trajet.km*1000)+" m":trajet.km.toFixed(1).replace(".",",")+" km"}</p><p className="text-[11px] opacity-80">{trajet.exact&&trajet.min!=null?"≈ "+trajet.min+" min en voiture":"à vol d'oiseau"}</p></div>}
  </div>
  {itineraire&&<div className="grid grid-cols-2 gap-2">
   <button type="button" disabled={busy} onClick={tracer} className="btn-or py-3 text-sm">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:trajet?<LocateFixed className="h-4 w-4"/>:<Navigation className="h-4 w-4"/>}{trajet?"Actualiser":"Itinéraire"}</button>
   <a href={lienItineraire(lat,lng)} target="_blank" rel="noreferrer" className="btn-ligne py-3 text-sm"><ExternalLink className="h-4 w-4"/>Google Maps</a>
  </div>}
  {erreur&&<p className="text-xs text-rose-300">{erreur}</p>}
 </div>;
}
