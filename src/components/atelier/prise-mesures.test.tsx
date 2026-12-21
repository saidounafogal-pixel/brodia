// @vitest-environment jsdom
import {render,screen,fireEvent,waitFor,cleanup} from "@testing-library/react";
import {afterEach,describe,it,expect,vi} from "vitest";
import {PriseMesures} from "./prise-mesures";
import type {Client,Fiche} from "@/lib/atelier/types";

const client:Client={id:"client-test",nom:"Test",prenom:"Client",telephone:"",sexe:"homme",user_id:null};
const fiche:Fiche={id:"fiche-test",client_id:client.id,modele:"boubou",mesures:{cou:40,poitrine:100},version:1,prise_le:"2026-12-01"};
afterEach(cleanup);
describe("Mensurations manuelles",()=>{
 it("ouvre directement les champs écrits sans avatar ni curseur, et n'ajoute aucune valeur par défaut",async()=>{
  const save=vi.fn().mockResolvedValue(undefined);
  render(<PriseMesures client={client} precedentes={[fiche]} onSave={save} onClose={()=>{}}/>);
  fireEvent.click(screen.getByRole("button",{name:/^Boubou /}));
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.queryByText("Pas à pas")).toBeNull();
  const cou=screen.getByRole("spinbutton",{name:"Tour de cou"}) as HTMLInputElement;
  expect(cou.value).toBe("");
  expect(cou.placeholder).toBe("40");
  expect((screen.getByRole("button",{name:"Enregistrer la fiche"}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(cou,{target:{value:"42.5"}});
  fireEvent.click(screen.getByRole("button",{name:"Enregistrer la fiche"}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith("boubou",{cou:42.5},expect.any(String)));
 });
 it("ouvre une ancienne fiche avec ses mesures et conserve les champs historiques",async()=>{
  const save=vi.fn().mockResolvedValue(undefined);
  render(<PriseMesures client={client} precedentes={[fiche]} initial={{modele:fiche.modele,mesures:fiche.mesures}} config={{masquees:["poitrine"]}} onSave={save} onClose={()=>{}}/>);
  const cou=screen.getByRole("spinbutton",{name:"Tour de cou"}) as HTMLInputElement;
  const poitrine=screen.getByRole("spinbutton",{name:"Tour de poitrine"}) as HTMLInputElement;
  expect(cou.value).toBe("40");expect(poitrine.value).toBe("100");
  fireEvent.change(cou,{target:{value:"41"}});
  fireEvent.click(screen.getByRole("button",{name:"Enregistrer la fiche"}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith("boubou",{cou:41,poitrine:100},expect.any(String)));
 });
 it("respecte les mesures personnalisées et bloque les nombres invalides",()=>{
  const save=vi.fn();
  render(<PriseMesures client={client} precedentes={[]} config={{masquees:["cou"],perso:[{cle:"perso_aisance",nom:"Aisance"}]}} onSave={save} onClose={()=>{}}/>);
  fireEvent.click(screen.getByRole("button",{name:/^Boubou /}));
  expect(screen.queryByRole("spinbutton",{name:"Tour de cou"})).toBeNull();
  const aisance=screen.getByRole("spinbutton",{name:"Aisance"});
  fireEvent.change(aisance,{target:{value:"251"}});
  expect((screen.getByRole("button",{name:"Enregistrer la fiche"}) as HTMLButtonElement).disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
 });
});
