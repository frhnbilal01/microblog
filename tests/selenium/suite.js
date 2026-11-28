/**
 * SQE Assignment 3 - Selenium WebDriver (JavaScript) suite for microblog.
 * Executes the 16 black-box test cases (TC01-TC16) designed in Task 1.
 *
 * Usage:  BASE_URL=http://localhost:5000 BROWSER=firefox node suite.js   (BROWSER defaults to chrome)
 * Output: results/results.json, results/results.log, results/screenshots/*.png
 */
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const firefox = require('selenium-webdriver/firefox');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const BASE = process.env.BASE_URL || 'http://localhost:5000';
const OUT = path.join(__dirname, 'results');
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const logStream = fs.createWriteStream(path.join(OUT, 'results.log'));
const log = (m) => { const l = `[${new Date().toISOString()}] ${m}`; console.log(l); logStream.write(l + '\n'); };

const RUN = Date.now().toString().slice(-7);          // unique suffix so the suite is re-runnable
const user = (n) => `${n}${RUN}`;
const PW = 'Passw0rd!';

async function newDriver() {
  // BROWSER=firefox|chrome (default chrome).  HEADLESS=0 shows the browser window (handy for demos).
  const browser = (process.env.BROWSER || 'chrome').toLowerCase();
  const headless = process.env.HEADLESS !== '0';
  let d;
  if (browser === 'firefox') {
    const o = new firefox.Options();
    if (process.env.FIREFOX_BIN) o.setBinary(process.env.FIREFOX_BIN);
    if (headless) o.addArguments('-headless');
    o.windowSize({ width: 1200, height: 900 });
    d = await new Builder().forBrowser('firefox').setFirefoxOptions(o).build();
  } else {
    const opts = new chrome.Options();
    opts.addArguments(...(headless ? ['--headless=new'] : []), '--no-sandbox', '--disable-dev-shm-usage', '--window-size=1200,900');
    const b = new Builder().forBrowser('chrome').setChromeOptions(opts);
    if (process.env.CHROMEDRIVER) b.setChromeService(new chrome.ServiceBuilder(process.env.CHROMEDRIVER));
    d = await b.build();
  }
  await d.manage().setTimeouts({ implicit: 0, pageLoad: 30000 });
  return d;
}

// ---- helpers (all use explicit waits, never sleep) -------------------------
const W = 10000;
// Retry wrapper: a page navigation between locating an element and using it raises
// StaleElementReferenceError; re-locating and retrying is the standard remedy.
async function retry(fn, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (e) { if (e.name !== 'StaleElementReferenceError' || i === tries - 1) throw e; }
  }
}
async function type(d, id, text) {
  await retry(async () => { const el = await d.wait(until.elementLocated(By.id(id)), W); await el.clear(); await el.sendKeys(text); });
}
async function click(d, id) {
  await retry(async () => { const el = await d.wait(until.elementLocated(By.id(id)), W);
    await d.wait(until.elementIsVisible(el), W); await el.click(); });
}
async function bodyText(d) { return retry(() => d.findElement(By.tagName('body')).getText()); }
async function waitText(d, text) {
  await d.wait(async () => (await bodyText(d)).includes(text), W, `text not found: "${text}"`);
}
async function register(d, u, email, pw = PW, pw2 = pw) {
  await d.get(`${BASE}/auth/register`);
  await type(d, 'username', u); await type(d, 'email', email);
  await type(d, 'password', pw); await type(d, 'password2', pw2);
  await click(d, 'submit');
}
async function login(d, u, pw = PW) {
  await d.get(`${BASE}/auth/login`);
  await type(d, 'username', u); await type(d, 'password', pw);
  await click(d, 'submit');
}
// The browser enforces HTML5 required/maxlength before the request is sent. To exercise the
// SERVER-side validators (the real boundary), the test removes those client-side attributes.
async function stripClientValidation(d) {
  await d.executeScript("document.querySelectorAll('input,textarea').forEach(e=>{e.removeAttribute('required');e.removeAttribute('maxlength');e.removeAttribute('minlength');});");
}
async function clickRetry(d, locator, tries = 3) {            // guards against stale elements after page refresh
  for (let i = 0; i < tries; i++) {
    try { const el = await d.wait(until.elementLocated(locator), W); await d.wait(until.elementIsVisible(el), W); await el.click(); return; }
    catch (e) { if (e.name !== 'StaleElementReferenceError' || i === tries - 1) throw e; }
  }
}
async function loginOK(d, u, pw = PW) {          // login and wait until the logged-in home page is shown
  await login(d, u, pw); await waitText(d, `Hi, ${u}!`);
}
async function logout(d) { await d.get(`${BASE}/auth/logout`); }
async function post(d, text) {
  await d.get(`${BASE}/index`);
  await type(d, 'post', text); await click(d, 'submit');
}
const urlPath = async (d) => new URL(await d.getCurrentUrl()).pathname;

// ---- test cases ------------------------------------------------------------
// Each: id, technique, title, input (documented), expected, fn(driver) -> actual string (throws on mismatch)
const U1 = user('alice'), U2 = user('bob'), U3 = user('carol');
const cases = [
  { id: 'TC01', tech: 'Equivalence Partitioning', title: 'Register with valid data',
    input: `username=${U1}, email=${U1}@test.com, password=${PW}`,
    expected: 'Flash "Congratulations, you are now a registered user!" and redirect to /auth/login',
    fn: async (d) => { await register(d, U1, `${U1}@test.com`); await waitText(d, 'Congratulations, you are now a registered user!');
      assert.strictEqual(await urlPath(d), '/auth/login'); return 'Success message shown, redirected to /auth/login'; } },

  { id: 'TC02', tech: 'Equivalence Partitioning', title: 'Register with invalid email format',
    input: `username=${user('bad')}, email=not-an-email, password=${PW}`,
    expected: 'Error "Invalid email address." and stays on /auth/register',
    fn: async (d) => { await register(d, user('bad'), 'not-an-email'); await waitText(d, 'Invalid email address');
      assert.strictEqual(await urlPath(d), '/auth/register'); return 'Validation error shown, user not created'; } },

  { id: 'TC03', tech: 'Equivalence Partitioning', title: 'Register with mismatching passwords',
    input: `password=${PW}, password2=Different1`,
    expected: 'Error "Field must be equal to password." and stays on /auth/register',
    fn: async (d) => { await register(d, user('mm'), `${user('mm')}@test.com`, PW, 'Different1');
      await waitText(d, 'Field must be equal to password'); return 'Mismatch error shown'; } },

  { id: 'TC04', tech: 'Boundary Value Analysis', title: 'Post of exactly 140 characters (upper boundary)',
    input: 'post body = 140 x "a"', expected: 'Post accepted: "Your post is now live!"',
    fn: async (d) => { await loginOK(d, U1); await post(d, 'a'.repeat(140)); await waitText(d, 'Your post is now live!');
      return 'Post accepted'; } },

  { id: 'TC05', tech: 'Boundary Value Analysis', title: 'Post of 141 characters (just above upper boundary)',
    input: 'post body = 141 x "b" (client-side maxlength removed to reach server validation)', expected: 'Rejected by server: "Field must be between 1 and 140 characters long."',
    fn: async (d) => { await loginOK(d, U1); await d.get(`${BASE}/index`); await stripClientValidation(d);
      await type(d, 'post', 'b'.repeat(141)); await click(d, 'submit'); await waitText(d, 'Field must be between 1 and 140 characters long');
      return 'Server-side length validation error shown'; } },

  { id: 'TC06', tech: 'Boundary Value Analysis', title: 'Empty post (0 characters, below lower boundary)',
    input: 'post body = "" (browser required-attribute active)', expected: 'Submit blocked by browser validation; no "Your post is now live!" message',
    fn: async (d) => { await loginOK(d, U1); await post(d, '');
      const t = await bodyText(d); assert.ok(!t.includes('Your post is now live!'));
      return 'Post not created (blocked by HTML5 required validation)'; } },

  { id: 'TC07', tech: 'Decision Table', title: 'Login: valid username + valid password (Rule R1)',
    input: `username=${U1}, password=${PW}`, expected: 'Logged in, redirected to home page "Hi, <user>!"',
    fn: async (d) => { await loginOK(d, U1); await waitText(d, `Hi, ${U1}!`); assert.strictEqual(await urlPath(d), '/index'); return 'Logged in, home page shown'; } },

  { id: 'TC08', tech: 'Decision Table', title: 'Login: valid username + wrong password (Rule R2)',
    input: `username=${U1}, password=WrongPass1`, expected: 'Flash "Invalid username or password", stays on login',
    fn: async (d) => { await login(d, U1, 'WrongPass1'); await waitText(d, 'Invalid username or password'); assert.strictEqual(await urlPath(d), '/auth/login'); return 'Rejected with error message'; } },

  { id: 'TC09', tech: 'Decision Table', title: 'Login: unknown username (Rule R3)',
    input: `username=ghost${RUN}, password=${PW}`, expected: 'Flash "Invalid username or password"',
    fn: async (d) => { await login(d, `ghost${RUN}`); await waitText(d, 'Invalid username or password'); return 'Rejected with error message'; } },

  { id: 'TC10', tech: 'Decision Table', title: 'Login: empty username, valid password (Rule R4)',
    input: `username="", password=${PW} (client-side required removed to reach server validation)`, expected: 'Server error "This field is required.", not logged in',
    fn: async (d) => { await d.get(`${BASE}/auth/login`); await stripClientValidation(d); await type(d, 'password', PW); await click(d, 'submit');
      await waitText(d, 'This field is required'); assert.strictEqual(await urlPath(d), '/auth/login'); return 'Server-side required-field error shown'; } },

  { id: 'TC11', tech: 'State Transition', title: 'Logged-out -> protected page redirects to login',
    input: 'GET /index while logged out', expected: 'Redirect to /auth/login?next=%2Findex',
    fn: async (d) => { await d.get(`${BASE}/index`); await d.wait(until.urlContains('/auth/login'), W);
      assert.ok((await d.getCurrentUrl()).includes('next=')); return 'Redirected to login with next param'; } },

  { id: 'TC12', tech: 'State Transition', title: 'Logged-in -> logout -> protected page blocked again',
    input: `login as ${U1}, GET /auth/logout, GET /explore`, expected: 'After logout /explore redirects to login (state: Logged-out)',
    fn: async (d) => { await loginOK(d, U1); await waitText(d, `Hi, ${U1}!`); await logout(d); await d.get(`${BASE}/explore`);
      await d.wait(until.urlContains('/auth/login'), W); return 'Session ended; protected page redirected to login'; } },

  { id: 'TC13', tech: 'Scenario-Based', title: 'End-to-end: register -> login -> post -> follow user',
    input: `register ${U2} and ${U3}; ${U2} posts; ${U3} follows ${U2}`,
    expected: `${U3} sees "You are following ${U2}!" and ${U2}'s post on home feed`,
    fn: async (d) => {
      await register(d, U2, `${U2}@test.com`); await loginOK(d, U2); await post(d, `Hello from ${U2}`); await waitText(d, 'Your post is now live!'); await logout(d);
      await register(d, U3, `${U3}@test.com`); await loginOK(d, U3);
      await d.get(`${BASE}/user/${U2}`);
      await clickRetry(d, By.css('input[type=submit][value="Follow"]'));
      await waitText(d, `You are following ${U2}!`);
      await d.get(`${BASE}/index`); await waitText(d, `Hello from ${U2}`);
      return 'Follow succeeded and followed user post visible in feed'; } },

  { id: 'TC14', tech: 'Error Guessing', title: 'Register with an already-used username',
    input: `username=${U1} (existing), new email`, expected: 'Error "Please use a different username."',
    fn: async (d) => { await register(d, U1, `other${RUN}@test.com`); await waitText(d, 'Please use a different username'); return 'Duplicate username rejected'; } },

  { id: 'TC15', tech: 'Error Guessing', title: "SQL-injection string in login username",
    input: `username=' OR '1'='1' --, password=x`, expected: 'Login fails with "Invalid username or password"; no server error',
    fn: async (d) => { await login(d, "' OR '1'='1' --", 'x'); await waitText(d, 'Invalid username or password'); return 'Injection treated as plain text, login refused'; } },

  { id: 'TC16', tech: 'Error Guessing', title: 'XSS payload in post body is escaped',
    input: '<script>document.title="XSS"</script>', expected: 'Payload shown as text; page title not changed to "XSS"',
    fn: async (d) => { await loginOK(d, U1); await post(d, '<script>document.title="XSS"</script>'); await waitText(d, 'Your post is now live!');
      assert.notStrictEqual(await d.getTitle(), 'XSS'); const t = await bodyText(d); assert.ok(t.includes('<script>'));
      return 'Script rendered as inert text (HTML-escaped)'; } },

  { id: 'TC17', tech: 'Error Guessing', title: 'Register with a 1-character password (weak password)',
    input: `username=${user('weak')}, password="a"`, expected: 'Rejected by a password-policy check (e.g. minimum length), stays on /auth/register',
    fn: async (d) => { await register(d, user('weak'), `${user('weak')}@test.com`, 'a'); await d.sleep(500);
      const t = await bodyText(d); assert.ok(!t.includes('Congratulations, you are now a registered user!'), 'weak password was ACCEPTED (no password policy)');
      return 'Rejected'; } },

  { id: 'TC18', tech: 'Boundary Value Analysis', title: 'Register with a 200-character username (exceeds DB column size 64)',
    input: 'username = 200 x "u"', expected: 'Rejected with a validation error (model column is String(64))',
    fn: async (d) => { const long = 'u'.repeat(200); await register(d, long, `long${RUN}@test.com`); await d.sleep(500);
      const t = await bodyText(d); assert.ok(!t.includes('Congratulations, you are now a registered user!'), '200-char username was ACCEPTED (no max-length validation)');
      return 'Rejected'; } },
];

(async () => {
  const results = [];
  log(`Base URL: ${BASE}  run-id: ${RUN}`);
  for (const tc of cases) {
    const d = await newDriver();               // fresh browser = clean session per test
    const r = { id: tc.id, technique: tc.tech, title: tc.title, input: tc.input, expected: tc.expected };
    try {
      r.actual = await tc.fn(d); r.status = 'PASS';
    } catch (e) {
      r.actual = `${e.name}: ${String(e.message).split('\n')[0]}`; r.status = 'FAIL';
    }
    try { fs.writeFileSync(path.join(SHOTS, `${tc.id}_${r.status}.png`), await d.takeScreenshot(), 'base64'); } catch (_) {}
    log(`${tc.id} [${tc.tech}] ${r.status} - ${tc.title} => ${r.actual}`);
    results.push(r);
    await d.quit();
  }
  const pass = results.filter((r) => r.status === 'PASS').length;
  log(`SUMMARY: ${pass}/${results.length} passed`);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  logStream.end();
  process.exit(pass === results.length ? 0 : 1);
})();
