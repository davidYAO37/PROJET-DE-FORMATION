const puppeteer = require('puppeteer');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const root = path.join(__dirname, '..');
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  const fileUrl = pathToFileURL(path.join(root, 'fiche-publicite-easy-medical.html')).href;
  await page.goto(fileUrl, { waitUntil: 'networkidle0' });
  await page.pdf({
    path: path.join(root, 'fiche-publicite-easy-medical.pdf'),
    format: 'A4',
    printBackground: true,
    margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' },
  });
  await browser.close();
  console.log('OK', fileUrl);
})().catch(e => { console.error(e); process.exit(1); });
