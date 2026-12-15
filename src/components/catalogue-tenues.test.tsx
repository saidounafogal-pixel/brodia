import {useState} from "react";
import {render,screen,fireEvent,waitFor,cleanup} from "@testing-library/react";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {UniversCatalogue,CatalogueTenues,CoutureAssociee} from "./catalogue-tenues";
import {listeTenues,agirTenue} from "@/lib/atelier/tenues";
vi.mock("@/hooks/use-session",()=>({useSession:()=>({user:{id:"client-test"}})}));
vi.mock("@/lib/catalogue",()=>({useAchats:()=>({data:[]})}));
vi.mock("@tanstack/react-router",()=>({Link:({children}:{children:React.ReactNode})=><a href="#test">{children}</a>}));
vi.mock("@/lib/atelier/tenues",()=>({
 listeTenues:vi.fn(),agirTenue:vi.fn(),TISSUS:["Bazin riche","Coton"],
 COULEURS:[{nom:"Bleu nuit",hex:"#18334e"},{nom:"Ivoire",hex:"#eee5d3"}],
 FILS:[{nom:"Doré",hex:"#d8b36a"},{nom:"Argenté",hex:"#d5d5d5"}],
}));
const tenue={id:"tenue-test",titre:"Boubou test",type:"boubou",sexe:"homme",description:"Fixture de test",photo:"/test.webp",broderie:{id:"broderie-test",titre:"Losanges test",apercu:"/motif.webp",credits:2,slug:"test"}};
const atelier={id:"atelier-test",nom:"Atelier test",whatsapp:"22790000000",prix:20000,delai:7,mesures:true};
function monter(){const qc=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});return render(<QueryClientProvider client={qc}><CatalogueTenues/></QueryClientProvider>);}
async function ouvrir(){monter();fireEvent.click(await screen.findByRole("button",{name:/Boubou test/}));}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(listeTenues).mockResolvedValue(JSON.stringify([tenue]));});
afterEach(cleanup);
describe("Catalogue double BrodIA",()=>{
 it("distingue les deux univers et change la sélection",()=>{
 function Demo(){const [v,setV]=useState<"broderies"|"tenues">("broderies");return <UniversCatalogue value={v} onChange={setV}/>;}
 render(<Demo/>);const b=screen.getByRole("button",{name:/Broderies numérisées/}),t=screen.getByRole("button",{name:/Modèles de couture/});
 expect(b.getAttribute("aria-pressed")).toBe("true");expect(b.style.color).not.toBe(t.style.color);fireEvent.click(t);expect(t.getAttribute("aria-pressed")).toBe("true");expect(b.getAttribute("aria-pressed")).toBe("false");
 });
 it("affiche la tenue et la vraie référence de broderie; bloque sans mesures",async()=>{
 vi.mocked(agirTenue).mockResolvedValue([{...atelier,mesures:false}]);
 await ouvrir();expect(screen.getByText("Losanges test")).toBeTruthy();
 expect(await screen.findByText(/Veuillez passer à votre atelier/)).toBeTruthy();
 expect(screen.queryByRole("button",{name:"Confirmer ma demande"})).toBeNull();
 expect(vi.mocked(agirTenue).mock.calls.some(([a])=>a.action==="commander")).toBe(false);
 });
 it("transmet le choix du tissu, couleur, fil, note et atelier une seule fois",async()=>{
 vi.mocked(agirTenue).mockImplementation(async a=>(a.action==="eligibilite"?[atelier]:{numero:"AT-0001"}) as never);
 await ouvrir();const confirmer=await screen.findByRole("button",{name:"Confirmer ma demande"});
 fireEvent.change(screen.getByLabelText("Tissu"),{target:{value:"Coton"}});
 fireEvent.click(screen.getByRole("button",{name:"Ivoire"}));fireEvent.click(screen.getByRole("button",{name:"Argenté"}));
 fireEvent.change(screen.getByLabelText("Instructions particulières"),{target:{value:"Manches longues"}});
 fireEvent.click(confirmer);await screen.findByText(/Demande AT-0001 envoyée/);
 const appels=vi.mocked(agirTenue).mock.calls.filter(([a])=>a.action==="commander");
 expect(appels).toHaveLength(1);expect(appels[0]?.[0]).toMatchObject({atelier:"atelier-test",tenue:"tenue-test",tissu:"Coton",couleur:"#eee5d3",fil:"#d5d5d5",note:"Manches longues"});
 await waitFor(()=>expect(screen.queryByRole("button",{name:"Confirmer ma demande"})).toBeNull());
 });
});

describe("Fiche du catalogue unique",()=>{
 it("présente uniquement la tenue correspondant au motif sélectionné",async()=>{
 const autre={...tenue,id:"tenue-autre",titre:"Autre vêtement",broderie:{...tenue.broderie,id:"autre-motif"}};
 vi.mocked(listeTenues).mockResolvedValue(JSON.stringify([tenue,autre]));
 vi.mocked(agirTenue).mockResolvedValue([atelier]);
 const qc=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
 render(<QueryClientProvider client={qc}><CoutureAssociee broderieId="broderie-test"/></QueryClientProvider>);
 expect(await screen.findByText("Cette broderie sur un vêtement")).toBeTruthy();
 expect(screen.getByAltText("Boubou test")).toBeTruthy();
 expect(screen.queryByAltText("Autre vêtement")).toBeNull();
 expect(screen.queryByText("Toutes les tenues")).toBeNull();
 expect(await screen.findByRole("button",{name:"Confirmer ma demande"})).toBeTruthy();
 });
});
