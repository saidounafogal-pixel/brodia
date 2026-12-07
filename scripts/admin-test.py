"""Captures du tableau de bord admin (données simulées). Prérequis : mock-serverfn.ts, mock-admin.ts, vite dev :3000"""
import asyncio, json, base64, time, sys
from urllib.parse import urlparse
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:3000'; REF='gpplgftpmrdnuyhkqivk'; OUT='/home/claude/brodia-web/captures'
SF=json.load(open('/tmp/mock_serverfn.json'))
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
JWT=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':'u1','email':'saidounafogal@gmail.com','exp':int(time.time())+86400,'role':'authenticated'})+'.sig'
USER={'id':'u1','email':'saidounafogal@gmail.com','aud':'authenticated','role':'authenticated','app_metadata':{},'user_metadata':{},'created_at':'2026-12-02T00:00:00Z'}
SESSION={'access_token':JWT,'refresh_token':'r','expires_at':int(time.time())+86400,'expires_in':86400,'token_type':'bearer','user':USER}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for nom,vp,dsf in [('pc',(1440,900),1),('mobile',(390,844),2)]:
            ctx=await b.new_context(viewport={'width':vp[0],'height':vp[1]},device_scale_factor=dsf)
            pg=await ctx.new_page()
            pg.on('console', lambda m: print('console:', m.text[:300]) if m.type=='error' and 'ERR_TUNNEL' not in m.text and 'Failed to load' not in m.text else None)
            async def sfn(route):
                seg=urlparse(route.request.url).path.split('/_serverFn/')[1]
                name=json.loads(base64.urlsafe_b64decode(seg+'='*(-len(seg)%4)))['export'].split('_createServerFn')[0]
                if name in SF: await route.fulfill(status=200,headers={'content-type':'application/json','x-tss-serialized':'true'},body=SF[name])
                else: print('non simulé:',name); await route.fulfill(status=500,body='{}')
            await pg.route('**/_serverFn/**',sfn)
            await pg.route('**/rest/v1/**',lambda r:r.fulfill(json=[]))
            await pg.route('**/auth/v1/user**',lambda r:r.fulfill(json=USER))
            await pg.goto(BASE+'/'); await pg.evaluate(f"localStorage.setItem('sb-{REF}-auth-token', JSON.stringify({json.dumps(SESSION)}))")
            await pg.goto(BASE+'/admin',wait_until='networkidle'); await pg.wait_for_timeout(2500)
            sections=['vue','argent','clients','bibliotheque','numerisations','ia','credits','reglages','journal'] if nom=='pc' else ['vue','clients']
            labels={'vue':"Vue d'ensemble",'argent':'Revenus et paiements','clients':'Utilisateurs','bibliotheque':'Bibliothèque','numerisations':'Numérisations','ia':'IA et coûts','credits':'Crédits','reglages':'Tarifs et réglages','journal':'Journal'}
            for s in sections:
                if nom=='pc': await pg.click(f"aside >> text={labels[s]}")
                elif s!='vue':
                    await pg.click('button[aria-label=Menu]'); await pg.wait_for_timeout(300); await pg.click(f"text={labels[s]}")
                await pg.wait_for_timeout(1500)
                await pg.screenshot(path=f'{OUT}/admin_{nom}_{s}.png',full_page=(nom=='pc' and s=='vue'))
            if nom=='pc':
                await pg.click("aside >> text=Utilisateurs"); await pg.wait_for_timeout(800)
                await pg.click("text=Aïcha Garba"); await pg.wait_for_timeout(1200)
                await pg.screenshot(path=f'{OUT}/admin_pc_fiche.png')
                await pg.keyboard.press('Escape'); await pg.mouse.click(100,100); await pg.wait_for_timeout(300)
                await pg.click("aside >> text=Bibliothèque"); await pg.wait_for_timeout(800)
                await pg.click("text=Ajouter un modèle"); await pg.wait_for_timeout(500)
                await pg.set_input_files('input[type=file]','/mnt/user-data/uploads/2029b9ae-image.jpg'); await pg.wait_for_timeout(1500)
                await pg.click("text=Numériser ce modèle"); await pg.wait_for_timeout(9000)
                await pg.fill("input[placeholder^='Titre du modèle']","Logo DAHIROU (test)")
                await pg.screenshot(path=f'{OUT}/admin_pc_ajout.png')
            await ctx.close()
        await b.close()
asyncio.run(main())
