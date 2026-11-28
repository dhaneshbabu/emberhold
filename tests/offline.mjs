// Inside Claude the PeerJS file can't load: every online entry point should point to the web version instead of hanging.
export default async ({ page, sleep, url, log }) => {
  await page.route('**/vendor/**', r => r.abort());
  await page.goto(url); await page.waitForFunction(() => window.__booted === 1, null, { timeout: 90000 });
  const say = () => page.evaluate(() => document.getElementById('onText').textContent);
  await page.evaluate(() => document.getElementById('bOnline').click()); await sleep(1500);
  log((/dhaneshbabu\.github\.io\/emberhold/.test(await say()) ? 'PASS' : 'FAIL') + ' menu: ' + await say());
  await page.evaluate(() => document.getElementById('bHost').click()); await sleep(1500);
  log((/github\.io/.test(await say()) ? 'PASS' : 'FAIL') + ' host button: ' + (await say()).slice(0, 60));
  await page.evaluate(() => { document.getElementById('joinCode').value = 'ABCD'; document.getElementById('joinF').requestSubmit(); }); await sleep(1500);
  log((/github\.io/.test(await say()) ? 'PASS' : 'FAIL') + ' join form: ' + (await say()).slice(0, 60));
  await page.evaluate(() => document.getElementById('bLan').click()); await sleep(300);
  log((/emberhold-server\.js/.test(await page.textContent('#lanText')) ? 'PASS' : 'FAIL') + ' LAN option explains the server');
};
