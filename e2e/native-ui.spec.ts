import {expect,test,type Page} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';

// Estas pruebas usan el Supabase configurado en apps/web/.env.local: crean cuentas
// reales con correos @example.com (sin confirmación por correo).

const uniqueEmail=(name:string)=>`${name}-${Date.now()}-${Math.random().toString(36).slice(2,8)}@example.com`;
const PASSWORD='brujula-e2e-123';

/** Preguntas en el orden que las sirve la base de datos. */
async function questionTexts(page:Page):Promise<string[]> {
  const response=await page.request.get('/api/questionnaire');
  expect(response.ok()).toBe(true);
  return (await response.json()).questions.map((q:{text:string})=>q.text);
}

async function register(page:Page,email:string,name='María José'){
  await page.goto('/');
  await page.getByRole('button',{name:'Registrarse'}).click();
  await page.getByLabel('¿Cómo te llamas?').fill(name);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByLabel('¿En qué etapa estás?').selectOption('Bachillerato');
  const province=page.getByLabel('Provincia',{exact:true}),canton=page.getByLabel('Cantón',{exact:true});
  await province.selectOption('PICHINCHA');await canton.selectOption('RUMIÑAHUI');
  await province.selectOption('AZUAY');await expect(canton).toHaveValue('');
  await province.selectOption('PICHINCHA');await canton.selectOption('DISTRITO METROPOLITANO DE QUITO');
  await page.getByRole('checkbox',{name:/Acepto que Brújula trate mis datos/}).check();
  await page.getByRole('button',{name:'Crear cuenta y empezar'}).click();
}

test('La cabecera muestra «Iniciar sesión» y «Registrarse» sin sesión',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Iniciar sesión'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Registrarse'})).toBeVisible();
  await page.getByRole('button',{name:'Encontrar mi rumbo'}).click();
  await expect(page.getByRole('heading',{name:/Vamos a conocerte/})).toBeVisible();
});

test('Registro, preguntas de la base, perfil, carreras, PDF, cierre e inicio de sesión',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const email=uniqueEmail('maria');
  const questions=await questionTexts(page);
  await register(page,email);
  await expect(page.getByRole('button',{name:'Cerrar sesión'})).toHaveCount(0); // el test ocupa la pantalla
  for(let i=0;i<questions.length;i++){
    await expect(page.getByRole('heading',{name:questions[i],exact:true})).toBeVisible();
    await page.getByRole('radio').nth([4,3,0,1,2,0][i%6]).click();
    if((i+1)%12===0){
      await expect(page.locator('.bcf-celebration')).toBeVisible();
      await page.waitForTimeout(2100);
    }
  }
  await expect(page.getByRole('heading',{name:'María José, tu rumbo toma forma.'})).toBeVisible();
  await expect(page.locator('.bdr-radar svg')).toBeVisible();
  // Las 5 mejores carreras según las respuestas, con su afinidad.
  const careerLinks=page.locator('.bdr-career-list .bdr-career-link');
  await expect(careerLinks).toHaveCount(5);
  await expect(page.locator('.bdr-match').first()).toContainText('%');
  const firstCareer=(await careerLinks.first().locator('.bdr-career-name').innerText()).trim();
  await careerLinks.first().click();
  await expect(page).toHaveURL(/\/carreras\/[a-z0-9-]+$/);
  await page.reload();await expect(page.getByRole('heading',{name:firstCareer,exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Volver a mi dashboard'}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Descargar PDF'}).click()]);
  const stream=await download.createReadStream();const chunks:Buffer[]=[];
  for await(const chunk of stream!)chunks.push(Buffer.from(chunk));
  expect((await PDFDocument.load(Buffer.concat(chunks))).getPageCount()).toBe(6); // perfil + 5 carreras
  // Cerrar sesión y volver a entrar: el perfil sigue guardado y no se repite el test.
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
  await page.getByRole('button',{name:'Sí, cerrar sesión'}).click();
  await expect(page.getByRole('button',{name:'Iniciar sesión'})).toBeVisible();
  await page.getByRole('button',{name:'Iniciar sesión'}).click();
  await page.getByLabel('Correo electrónico').fill(email.toUpperCase());
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.locator('form').getByRole('button',{name:'Iniciar sesión'}).click();
  await expect(page.getByRole('heading',{name:'María José, tu rumbo toma forma.'})).toBeVisible();
  expect(errors).toEqual([]);
});

test('No permite registrarse dos veces con el mismo correo',async({page})=>{
  const email=uniqueEmail('dup');
  await register(page,email,'Alex');
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByRole('button',{name:'Registrarse'}).click();
  await page.getByLabel('¿Cómo te llamas?').fill('Alex');
  await page.getByLabel('Correo electrónico').fill(` ${email.toUpperCase()} `);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByLabel('¿En qué etapa estás?').selectOption('Educación superior');
  await page.getByRole('checkbox',{name:/Acepto que Brújula trate mis datos/}).check();
  await page.getByRole('button',{name:'Crear cuenta y empezar'}).click();
  await expect(page.getByRole('alert')).toHaveText('El correo ya se encuentra en uso.');
});

test('Credenciales incorrectas muestran un error',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Iniciar sesión'}).click();
  await page.getByLabel('Correo electrónico').fill(uniqueEmail('nadie'));
  await page.getByLabel('Contraseña').fill('incorrecta-123');
  await page.locator('form').getByRole('button',{name:'Iniciar sesión'}).click();
  await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos');
});
