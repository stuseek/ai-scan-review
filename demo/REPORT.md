# Scan of snyk-labs/nodejs-goof

Risk: **critical**. Open findings: 183 (25 critical, 52 high, 37 medium, 69 low). False positives: 9.

The repository has many confirmed issues, mostly from years-old production dependencies, and several are critical. The most serious code-level problem is shell command injection reachable through the todo creation path, followed by a NoSQL operator login bypass and missing authentication on state-changing routes.

## Fix first

1. **Shell command built from a variable**<br>routes/index.js line 174 builds a shell command with exec('identify ' + url) from a value captured out of the request body, so shell metacharacters in POST /create input can run arbitrary OS commands (severity: high).<br>Fix: Replace exec with execFile or spawn and pass arguments as an array, and validate the URL against a strict allowlist of formats before it reaches any process call.
2. **Request data passed straight into a database query**<br>routes/index.js line 52 passes req.body.password unchanged into User.find, so an object such as a MongoDB operator can replace the password and bypass login, and passwords are compared in plaintext (severity: high).<br>Fix: Coerce the password and username to strings before querying, and replace plaintext comparison with a salted hash check such as bcrypt or argon2.
3. **Todo create/edit/update/delete routes have no authentication**<br>app.js line 61 registers /create, /destroy/:id, /edit/:id, /update/:id and /import without routes.isLoggedIn, so anonymous clients can create, change or delete Todo items, and GET-based deletion can be triggered cross-site (severity: high).<br>Fix: Apply routes.isLoggedIn to all Todo write routes, check item ownership in each handler, and change destructive actions to POST with a CSRF token.

## Next steps

1. Upgrade the critical production dependencies (mongoose, ejs, lodash, handlebars, express-fileupload, typeorm, mongodb) and re-run the test suite after each major jump.
2. Require authentication on the /import route at app.js line 64 and review how uploaded zip archives are extracted in routes/index.js.
3. Escape redirectPage in views/admin.ejs line 17 with \<%= %\> and validate it against an allowlist of internal paths before rendering.
4. Replace the unmaintained st package serving ./public at app.js line 72 with express.static, and remove npmconf if it is not used by app code.

## Confirmed in code and configuration

| Severity | Finding | Place | Found by |
| --- | --- | --- | --- |
| high | Request data passed straight into a database query | routes/index.js:52 | scanner |
| high | Shell command built from a variable | routes/index.js:174 | scanner |
| high | Request data deep-merged into an object | routes/index.js:360 | scanner |
| high | Unescaped redirectPage rendered into admin view (XSS) | views/admin.ejs:17 | agent |
| high | Todo create/edit/update/delete routes have no authentication | app.js:61 | agent |
| high | Import route has no authentication check | app.js:64 | agent |
| medium | Hardcoded password or secret | mongoose-db.js:52 | scanner |
| medium | Third-party action not pinned to a commit | .github/workflows/snyk-code.yml:8 | scanner |
| medium | Container runs as root | Dockerfile | scanner |
| medium | Hardcoded session signing secret ('keyboard cat') | app.js:43 | agent |
| medium | Open redirect via unvalidated redirectPage | routes/index.js:74 | agent |
| medium | Zip extraction without path validation (zip slip) with old adm-zip | routes/index.js:270 | agent |
| medium | No rate limiting or lockout on login | routes/index.js:50 | agent |
| medium | Unauthenticated user creation with client-controlled role | routes/users.js:34 | agent |
| medium | Unauthenticated read of user records | routes/users.js:8 | agent |
| medium | Session not regenerated on login (session fixation) | routes/index.js:68 | agent |
| medium | Error handler (stack traces to client) enabled by default because NODE\_ENV is never set | app.js:79 | agent |
| medium | No upload size limit on multipart uploads (express-fileupload with no limits) | app.js:49 | agent |
| medium | Async GET /users handler has no error handling around the database call | routes/users.js:16 | agent |
| medium | Chat message array grows without any count or size cap | routes/index.js:366 | agent |
| low | Math.random() used for a security value | routes/index.js:330 | scanner |
| low | Dockerfile base image pinned by tag only, not by digest | Dockerfile:2 | agent |
| low | Build-time npm update ignores the lockfile versions | Dockerfile:9 | agent |
| low | Unbounded "latest" dependency ranges in package.json | package.json:36 | agent |
| low | Session cookie lacks secure and sameSite flags | app.js:45 | agent |
| low | Hardcoded token-shaped value in app.js with no service use | app.js:83 | agent |
| low | Startup code writes the hardcoded token to the console log | app.js:84 | agent |
| low | Hardcoded database credentials for MySQL root account | typeorm-db.js:12 | agent |
| low | MySQL port published to all host interfaces | docker-compose.yml:27 | agent |
| low | MongoDB port published to all host interfaces without authentication | docker-compose.yml:19 | agent |
| low | Admin route only checks a session flag; no role check | routes/index.js:128 | agent |
| low | Each line of an imported text file creates a database document with no cap | routes/index.js:298 | agent |
| low | Chat message list readable without authentication | routes/index.js:345 | agent |
| low | No CSRF protection on session-authenticated POST /account\_details (cookie has no sameSite) | app.js:58 | agent |
| low | No .dockerignore: whole build context copied into the image | Dockerfile:6 | agent |
| low | Zip branch discards extracted backup.txt contents; readFile callback is a no-op and reads the wrong path | routes/index.js:272 | agent |

## Proposed fixes

<details>
<summary>bson@0.4.23 has 2 known vulnerabilities (package-lock.json)</summary>

Sets bson to 1.1.4 or later with "overrides" in package.json, also for the packages that ask for the old version. package-lock.json is updated too.

~~~~diff
--- a/package.json
+++ b/package.json
@@ -52,6 +52,9 @@
     "browserify": "^13.1.1",
     "nodemon": "^2.0.7",
     "snyk": "^1.244.0"
   },
-  "license": "Apache-2.0"
+  "license": "Apache-2.0",
+  "overrides": {
+    "bson@0.4.23": "^1.1.4"
+  }
 }
~~~~

Check after the fix: **fixed**. bson@0.4.23 is not used any more. 1.1.4 is a big step from 0.4.23: the package that uses bson was not made for it, so test it well. Tests were not run.

</details>

<details>
<summary>lodash@4.17.4 has 9 known vulnerabilities (package-lock.json)</summary>

Upgrade lodash from 4.17.4 to 4.18.1 in package.json, both the direct dependency and the npm overrides entry, so the nested lodash copies (including the 4.17.10 transitive copy) resolve to the same patched version. This addresses the nine listed advisories (ReDoS, command injection, prototype pollution, and the CVE-2026-4800 and CVE-2025-13465 entries). The 4.18.0 version flagged by the re-check is no longer used. Developers should run npm install to regenerate package-lock.json, confirm \`npm ls lodash\` shows a single 4.18.1 copy, and test the lodash-dependent code paths (template rendering, \_.unset/\_.omit/\_.pullAt usage, and any string-matching helpers) before release.

~~~~diff
--- a/package.json
+++ b/package.json
@@ -30,9 +30,9 @@
     "file-type": "^8.1.0",
     "hbs": "^4.0.4",
     "humanize-ms": "1.0.1",
     "jquery": "^2.2.4",
-    "lodash": "4.17.4",
+    "lodash": "4.18.1",
     "marked": "0.3.5",
     "method-override": "latest",
     "moment": "2.15.1",
     "mongodb": "^3.5.9",
@@ -52,6 +52,9 @@
     "browserify": "^13.1.1",
     "nodemon": "^2.0.7",
     "snyk": "^1.244.0"
   },
+  "overrides": {
+    "lodash": "4.18.1"
+  },
   "license": "Apache-2.0"
 }
~~~~

Check after the fix: **fixed**. lodash@4.17.4 is not used any more. Other versions with known vulnerabilities are: 4.17.10. Tests were not run.

</details>

<details>
<summary>Request data passed straight into a database query (routes/index.js:52)</summary>

The login handler passed req.body.username and req.body.password directly into User.find, so an object such as {"$ne": null} could be used as the password for NoSQL operator injection. The handler now requires both values to be strings before the query runs, and any other input gets the existing 401 response. Developers should test a normal login with a valid email and password, a wrong password, and a JSON body where password is an object, which should return 401. Passwords are still stored and compared in plaintext; that is a separate issue and was not changed here.

~~~~diff
--- a/routes/index.js
+++ b/routes/index.js
@@ -47,9 +47,9 @@
     });
 };
 
 exports.loginHandler = function (req, res, next) {
-  if (validator.isEmail(req.body.username)) {
+  if (typeof req.body.username === 'string' && typeof req.body.password === 'string' && validator.isEmail(req.body.username)) {
     User.find({ username: req.body.username, password: req.body.password }, function (err, users) {
       if (users.length > 0) {
         const redirectPage = req.body.redirectPage
         const session = req.session
~~~~

Check after the fix: **fixed**. routes/index.js:51 now requires typeof req.body.username and typeof req.body.password to both be 'string' before User.find at line 52 runs. Objects and arrays such as {"$ne": null} fail the check and get a 401, so operator injection through these fields is no longer possible. The passwords are still compared in plaintext at line 52, which the original finding also mentioned, so that part of the weakness remains. The applied change does not break the code: it uses no new names and the brackets and callers are intact. Tests were not run.

</details>

<details>
<summary>Shell command built from a variable (routes/index.js:174)</summary>

The image URL from POST /create was concatenated into a shell string passed to exec('identify ' + url), so shell metacharacters in the URL would run as commands. The call now uses execFile('identify', \[url\]), which passes the URL as a single argument without a shell, and the URL is checked with validator.isURL (http/https only) before the call. The execFile import replaces the exec import in routes/index.js. Developers should test: a normal image URL in a todo still triggers identify and the todo saves, and a URL containing shell characters is skipped or treated as a plain argument.

~~~~diff
--- a/routes/index.js
+++ b/routes/index.js
@@ -7,9 +7,9 @@
 var ms = require('ms');
 var streamBuffers = require('stream-buffers');
 var readline = require('readline');
 var moment = require('moment');
-var exec = require('child_process').exec;
+var execFile = require('child_process').execFile;
 var validator = require('validator');
 
 // zip-slip
 var fileType = require('file-type');
@@ -170,15 +170,21 @@
   if (typeof (item) == 'string' && item.match(imgRegex)) {
     var url = item.match(imgRegex)[1];
     console.log('found img: ' + url);
 
-    exec('identify ' + url, function (err, stdout, stderr) {
-      console.log(err);
-      if (err !== null) {
-        console.log('Error (' + err + '):' + stderr);
-      }
-    });
+    if (validator.isURL(url, { require_protocol: true, protocols: ['http', 'https'] })) {
+      // execFile passes the URL as a single argument, so the shell never parses it
+      execFile('identify', [url], function (err, stdout, stderr) {
+        console.log(err);
+        if (err !== null) {
+          console.log('Error (' + err + '):' + stderr);
+        }
+      });
+    } else {
+      console.log('skipping identify for invalid image URL');
+    }
 
+
   } else {
     item = parse(item);
   }
~~~~

Check after the fix: **fixed**. routes/index.js:176 now calls execFile('identify', \[url\]), so the URL is passed as a single argv entry and no shell parses it. The URL is also gated at line 174 by validator.isURL with require\_protocol and protocols http/https, so it must begin with http:// or https:// and cannot start with a dash. The validator import (line 12) and execFile import (line 11) are both present, and the remaining exec calls in the file (lines 39, 226) are Mongoose query .exec(), not child\_process. Tests were not run.

</details>

<details>
<summary>Hardcoded session signing secret ('keyboard cat') (app.js:43)</summary>

The express-session signing secret was the hardcoded public default 'keyboard cat', so anyone could forge connect.sid cookies. app.js now reads the secret from process.env.SESSION\_SECRET and throws at startup if it is not set. Developers must set SESSION\_SECRET in every environment (including local dev and tests) before starting the app, and rotate the value on deployed instances, which invalidates existing sessions.

~~~~diff
--- a/app.js
+++ b/app.js
@@ -38,10 +38,13 @@
 app.set('views', path.join(__dirname, 'views'));
 app.set('view engine', 'ejs');
 app.use(logger('dev'));
 app.use(methodOverride());
+if (!process.env.SESSION_SECRET) {
+  throw new Error('SESSION_SECRET environment variable must be set');
+}
 app.use(session({
-  secret: 'keyboard cat',
+  secret: process.env.SESSION_SECRET,
   name: 'connect.sid',
   cookie: { path: '/' }
 }))
 app.use(bodyParser.json());
~~~~

Check after the fix: **fixed**. app.js:42-46 now reads the session secret from process.env.SESSION\_SECRET and throws at startup if it is unset or empty. A repo-wide grep finds no remaining 'keyboard cat' in code; the only hits are in README.md docs, not in runtime code. The change does not break the code: no new undefined names, and the session middleware is still configured correctly. Tests were not run.

</details>

## Retest plan

<details>
<summary>25 checks</summary>

| Endpoint | Parameter | Login | After the fix |
| --- | --- | --- | --- |
| POST /login | body.username, body.password | none | When username or password is sent as a JSON object or array instead of a string, the request is rejected with 400 or 401 and no session is created. Normal string credentials still log in. |
| POST /create | body.content | logged-in user | A content value containing a markdown image link whose URL includes shell metacharacters is handled as plain data: the request returns normally (302 or 400) and no extra process side effects occur. Ordinary todo text is still created and returned. |
| PUT /chat | body.message | logged-in user | A message object that includes reserved fields (id, userName, timestamp) keeps the server-assigned values for those fields. Keys that would alter object prototypes are ignored, and the response is {ok:true} only for valid credentials. Anonymous or invalid auth returns 403. |
| GET /login | query.redirectPage | none | A redirectPage query value containing HTML special characters is HTML-escaped in the rendered hidden input, so the response does not contain unescaped markup that breaks out of the value attribute. |
| POST /create | body.content | none | An anonymous POST /create is rejected (redirect to / or 401) and no todo is created. The same request with a logged-in session succeeds. |
| GET /destroy/:id | path id | none | An anonymous GET /destroy/:id does not delete the todo and is rejected (redirect to / or 401). A logged-in user can delete their todo. |
| POST /update/:id | path id, body.content | none | An anonymous POST /update/:id does not modify the todo and is rejected (redirect to / or 401). A logged-in user can update the todo. |
| GET /edit/:id | path id | none | An anonymous GET /edit/:id does not render the edit view and is rejected (redirect to / or 401). A logged-in user receives the edit view. |
| POST /import | multipart file field importFile | none | An anonymous multipart POST /import is rejected (redirect to / or 401) and no file is parsed or todo created. A logged-in user's upload is processed. |
| POST /login | body.redirectPage | none | After a successful login, a redirectPage pointing to an external origin (absolute URL or protocol-relative URL) is not followed; the response redirects to /admin or another same-site relative path. |
| POST /import | multipart file field importFile (ZIP) | logged-in user | A ZIP upload containing entries with parent-directory path segments or absolute paths does not write any file outside the extraction directory. The request is rejected or the unsafe entries are skipped, and files outside the directory are not created. |
| POST /login | body.username, body.password | none | Repeated failed login attempts for the same account from one client are throttled: after a set number of failures the endpoint returns 429 (or a temporary lockout response), and a correct password is not accepted during the lockout window. |
| POST /users | body.name, body.address, body.role | logged-in user | An anonymous POST /users is rejected with 401 or 403 and no record is created. For a logged-in non-admin user, a body.role value of admin is ignored or rejected with 400 and the stored role is not set from the request. |
| GET /users | none | none | An anonymous GET /users is rejected with 401 or 403 and returns no user rows. A logged-in user receives a response. |
| POST /login | body.username, body.password | none | A session cookie value sent by the client before login is not accepted after login: the Set-Cookie response on successful login issues a new session identifier that differs from the pre-login one. |
| POST /import | multipart file field importFile | logged-in user | A multipart upload larger than the configured limit is rejected with 413 and is not fully buffered; the server remains responsive to subsequent requests. |
| GET /users | none | logged-in user | When the database is unavailable, GET /users returns a 500 error response and the process stays running and able to serve later requests. |
| PUT /chat | body.message | logged-in user | Messages beyond the configured maximum count or total size are rejected (413 or 400) or evict older entries, so the stored message count and GET /chat response size stay within the limit. Valid credentials are required; anonymous calls return 403. |
| PUT /chat | body.auth.name, body.auth.password | none | A request using the admin account name with a guessed or incorrect password is rejected with 403. The admin password is not a predictable or short value that can be matched by guessing. |
| GET / | none | none | The Set-Cookie header for the session cookie includes the Secure attribute and a SameSite attribute (Lax or Strict), and HttpOnly remains set. |
| GET /admin | none | logged-in user | A logged-in user without the admin role is denied access to GET /admin and GET /account\_details (redirect or 403), while a user with the admin role receives the page. |
| POST /import | multipart file field importFile (text) | logged-in user | A text upload with more lines than the configured maximum is rejected (400 or 413) or stops creating todos at the maximum, so the number of todo records created per request does not exceed the cap. |
| GET /chat | none | none | An anonymous GET /chat is rejected with 401 or 403 and returns no messages. A logged-in user receives the message list. |
| POST /account\_details | body.email, body.phone, body.firstname, body.lastname, body.country | logged-in user | A POST /account\_details request that comes from a different origin (cross-site Origin or Referer) or lacks a valid CSRF token is rejected with 403. The same-origin request from the logged-in user renders the account view. |
| POST /import | multipart file field importFile (ZIP containing backup.txt) | logged-in user | Importing a ZIP that contains backup.txt creates todo items from that file's contents, and the response does not depend on an unrelated backup.txt in the server working directory. |

</details>

## The rest

<details>
<summary>Packages with known vulnerabilities (140)</summary>

| Severity | Package | Dependency | Fixed in | Verdict |
| --- | --- | --- | --- | --- |
| critical | bson@0.4.23 | transitive | 1.1.4 | Confirmed |
| critical | cross-spawn@4.0.2 | transitive | 7.1.1 | Unsure |
| critical | ejs@1.0.0 | direct | 3.1.10 | Confirmed |
| critical | ejs@0.8.8 | transitive | 3.1.10 | Confirmed |
| critical | express-fileupload@0.0.5 | direct | 1.1.9 | Confirmed |
| critical | form-data@2.3.3 | transitive | 2.5.6 | Unsure |
| critical | handlebars@4.0.14 | transitive | 4.7.10 | Confirmed |
| critical | json-schema@0.2.3 | transitive | 0.4.0 | Unsure |
| critical | lodash@4.17.4 | direct | 4.18.0 | Confirmed |
| critical | minimist@1.2.0 | transitive | 1.2.6 | Unsure |
| critical | mongodb@3.5.9 | direct | 7.8.0 | Confirmed |
| critical | mongoose@4.2.4 | direct | 8.9.5 | Confirmed |
| critical | babel-traverse@6.26.0 | transitive |  | Unsure |
| critical | cross-spawn@5.1.0 | transitive | 7.1.1 | Unsure |
| critical | handlebars@4.0.11 | transitive | 4.7.10 | Confirmed |
| critical | lodash@4.17.10 | transitive | 4.18.0 | Confirmed |
| critical | minimist@0.0.8 | transitive | 1.2.6 | Unsure |
| critical | mixin-deep@1.3.1 | transitive | 1.3.2 | Unsure |
| critical | set-value@2.0.0 | transitive | 4.0.1 | Unsure |
| critical | set-value@0.4.3 | transitive | 4.0.1 | Unsure |
| critical | minimist@0.0.10 | transitive | 1.2.6 | Unsure |
| critical | sha.js@2.4.11 | transitive | 2.4.12 | Not reviewed |
| critical | typeorm@0.2.24 | direct | 0.3.31 | Confirmed |
| critical | minimist@1.2.5 | transitive | 1.2.6 | Unsure |
| critical | underscore@1.9.1 | transitive | 1.13.8 | Unsure |
| high | adm-zip@0.4.7 | direct | 0.6.1 | Confirmed |
| high | body-parser@1.9.0 | direct | 2.4.0 | Confirmed |
| high | brace-expansion@1.1.11 | transitive | 5.0.12 | Unsure |
| high | ansi-regex@5.0.0 | transitive | 6.0.1 | Unsure |
| high | y18n@4.0.0 | transitive |  | Unsure |
| high | ini@1.3.5 | transitive | 1.3.6 | Confirmed |
| high | dicer@0.3.0 | transitive |  | Confirmed |
| high | diff@1.4.0 | transitive | 8.0.3 | Unsure |
| high | dustjs-linkedin@2.5.0 | direct | 3.0.0 | Confirmed |
| high | debug@2.2.0 | transitive | 3.1.0 | Confirmed |
| high | negotiator@0.5.3 | transitive | 0.6.1 | Confirmed |
| high | qs@2.4.2 | transitive | 6.16.0 | Confirmed |
| high | figlet@1.5.0 | transitive | 1.11.3 | Unsure |
| high | fresh@0.2.4 | transitive | 0.5.2 | Confirmed |
| high | async@2.6.3 | transitive | 3.2.2 | Unsure |
| high | lodash@4.17.21 | transitive | 4.18.0 | Unsure |
| high | ms@0.6.2 | transitive | 2.0.0 | Confirmed |
| high | ini@1.1.0 | transitive | 1.3.6 | Confirmed |
| high | ansi-regex@4.1.0 | transitive | 6.0.1 | Unsure |
| high | js-yaml@3.13.1 | transitive | 4.3.2 | Unsure |
| high | kerberos@0.0.24 | transitive | 1.0.0 | Confirmed |
| high | marked@0.3.5 | direct | 4.0.10 | Confirmed |
| high | mime@1.3.4 | transitive | 2.0.3 | Confirmed |
| high | minimatch@3.0.4 | transitive | 10.2.3 | Unsure |
| high | moment@2.15.1 | direct | 2.29.2 | Confirmed |
| high | mongodb@2.0.46 | transitive | 3.1.13 | Confirmed |
| high | mpath@0.1.1 | transitive | 0.8.4 | Confirmed |
| high | negotiator@0.4.9 | transitive | 0.6.1 | Confirmed |
| high | semver@1.1.4 | transitive | 5.7.3 | Confirmed |
| high | kind-of@6.0.2 | transitive | 6.0.3 | Unsure |
| high | braces@2.3.2 | transitive | 3.0.3 | Unsure |
| high | decode-uri-component@0.2.0 | transitive | 0.5.1 | Unsure |
| high | semver@5.5.0 | transitive | 7.5.2 | Unsure |
| high | ansi-regex@3.0.0 | transitive | 6.0.1 | Unsure |
| high | y18n@3.2.1 | transitive | 3.2.2 | Unsure |
| high | path-to-regexp@0.1.3 | transitive | 1.9.0 | Confirmed |
| high | qs@2.2.4 | transitive | 6.14.1 | Confirmed |
| high | qs@6.5.2 | transitive | 6.16.0 | Unsure |
| high | semver@5.7.0 | transitive | 7.5.2 | Unsure |
| high | st@0.2.4 | direct | 1.2.2 | Confirmed |
| high | mime@1.2.11 | transitive | 2.0.3 | Confirmed |
| high | negotiator@0.2.8 | transitive | 0.6.1 | Confirmed |
| high | validator@13.5.2 | direct | 13.15.22 | Confirmed |
| medium | ajv@6.10.2 | transitive | 8.18.0 | Unsure |
| medium | express@4.12.4 | direct | 4.20.0 | Confirmed |
| medium | ms@0.7.1 | transitive | 2.0.0 | Confirmed |
| medium | hbs@4.0.4 | direct |  | Confirmed |
| medium | highlight.js@9.18.1 | transitive | 10.4.1 | Unsure |
| medium | jquery@2.2.4 | direct | 3.5.0 | Confirmed |
| medium | bl@2.2.0 | transitive |  | Confirmed |
| medium | morgan@1.10.0 | direct | 1.12.1 | Confirmed |
| medium | mquery@1.6.3 | transitive | 3.2.3 | Confirmed |
| medium | ms@0.7.3 | direct | 2.0.0 | Confirmed |
| medium | npmconf@0.0.24 | direct | 2.1.3 | Confirmed |
| medium | hosted-git-info@2.6.0 | transitive | 2.8.9 | Not reviewed |
| medium | mem@1.1.0 | transitive | 4.0.0 | Unsure |
| medium | micromatch@3.1.10 | transitive | 4.0.8 | Unsure |
| medium | path-parse@1.0.5 | transitive | 1.0.7 | Unsure |
| medium | yargs-parser@8.1.0 | transitive | 13.1.2 | Unsure |
| medium | yargs-parser@9.0.2 | transitive | 13.1.2 | Unsure |
| medium | request@2.88.0 | transitive |  | Unsure |
| medium | tough-cookie@2.4.3 | transitive | 4.1.3 | Unsure |
| medium | uuid@3.3.2 | transitive | 11.1.1 | Unsure |
| medium | xml2js@0.4.23 | transitive | 0.5.0 | Unsure |
| low | lodash@4.17.15 | transitive, dev | 4.18.0 | Confirmed |
| low | semver@6.3.0 | transitive, dev | 7.5.2 | Confirmed |
| low | @snyk/snyk-cocoapods-plugin@2.0.1 | transitive, dev | 2.5.3 | Confirmed |
| low | bl@3.0.0 | transitive, dev |  | Confirmed |
| low | bn.js@4.11.8 | transitive, dev | 4.12.3 | Confirmed |
| low | braces@3.0.2 | transitive, dev | 3.0.3 | Confirmed |
| low | browserify-sign@4.0.4 | transitive, dev | 4.2.2 | Confirmed |
| low | cached-path-relative@1.0.2 | transitive, dev | 1.1.0 | Confirmed |
| low | cipher-base@1.0.4 | transitive, dev | 1.0.5 | Confirmed |
| low | cookie@0.1.2 | transitive | 0.7.0 | Confirmed |
| low | debug@4.1.1 | transitive |  | Confirmed |
| low | degenerator@1.0.4 | transitive, dev | 3.0.1 | Confirmed |
| low | dot-prop@4.2.0 | transitive, dev | 4.2.1 | Confirmed |
| low | xml2js@0.4.19 | transitive, dev | 0.5.0 | Confirmed |
| low | elliptic@6.4.1 | transitive, dev | 6.6.1 | Confirmed |
| low | cross-spawn@6.0.5 | transitive, dev | 7.1.1 | Confirmed |
| low | cookie@0.4.1 | transitive | 0.7.0 | Confirmed |
| low | got@6.7.1 | transitive, dev | 12.1.0 | Confirmed |
| low | hosted-git-info@2.8.5 | transitive, dev | 2.8.9 | Confirmed |
| low | http-cache-semantics@4.1.0 | transitive, dev | 4.3.0 | Confirmed |
| low | debug@3.2.6 | transitive, dev |  | Confirmed |
| low | ip@1.1.5 | transitive, dev | 2.0.1 | Confirmed |
| low | jszip@3.2.2 | transitive, dev | 3.8.0 | Confirmed |
| low | lodash.set@4.3.2 | transitive, dev |  | Confirmed |
| low | nconf@0.10.0 | transitive, dev | 0.11.4 | Confirmed |
| low | netmask@1.0.6 | transitive, dev | 2.0.1 | Confirmed |
| low | got@9.6.0 | transitive, dev | 12.1.0 | Confirmed |
| low | semver@5.7.1 | transitive, dev | 7.5.2 | Confirmed |
| low | on-headers@1.0.2 | transitive | 1.1.0 | Confirmed |
| low | pac-resolver@3.0.0 | transitive, dev | 5.0.0 | Confirmed |
| low | parse-path@4.0.1 | transitive, dev | 5.0.0 | Confirmed |
| low | parse-url@5.0.1 | transitive, dev | 8.1.0 | Confirmed |
| low | path-parse@1.0.6 | transitive, dev | 1.0.7 | Confirmed |
| low | pbkdf2@3.0.17 | transitive, dev | 3.1.7 | Confirmed |
| low | picomatch@2.3.0 | transitive, dev | 4.0.4 | Confirmed |
| low | send@0.12.3 | transitive | 0.19.0 | Confirmed |
| low | serve-static@1.9.3 | transitive | 1.16.0 | Confirmed |
| low | shell-quote@1.6.1 | transitive, dev | 1.9.0 | Confirmed |
| low | snyk@1.278.1 | direct, dev | 1.1297.3 | Confirmed |
| low | snyk-docker-plugin@1.33.1 | transitive, dev | 5.6.5 | Confirmed |
| low | snyk-go-plugin@1.11.1 | transitive, dev | 1.19.1 | Confirmed |
| low | snyk-gradle-plugin@3.2.2 | transitive, dev | 4.5.0 | Confirmed |
| low | snyk-mvn-plugin@2.7.0 | transitive, dev | 2.31.3 | Confirmed |
| low | tmp@0.1.0 | transitive, dev | 0.2.6 | Confirmed |
| low | snyk-php-plugin@1.7.0 | transitive, dev | 1.10.0 | Confirmed |
| low | snyk-python-plugin@1.16.0 | transitive, dev | 1.24.2 | Confirmed |
| low | snyk-sbt-plugin@2.11.0 | transitive, dev | 2.16.2 | Confirmed |
| low | diff@4.0.2 | transitive, dev | 8.0.3 | Confirmed |
| low | tmp@0.0.33 | transitive, dev | 0.2.6 | Confirmed |
| low | toml@3.0.0 | transitive, dev | 5.0.1 | Confirmed |
| low | word-wrap@1.2.3 | transitive, dev | 1.2.4 | Confirmed |

</details>

<details>
<summary>Unsure (7)</summary>

| Severity | Finding | Place | Found by |
| --- | --- | --- | --- |
| high | Vulnerable st 0.2.4 static middleware serves /public (path traversal risk, CVE-2014-3744 / CVE-2017-16224) | app.js:72 | agent |
| high | Delete authorization bypassed via prototype-polluted canDelete (inherited property check) | routes/index.js:372 | agent |
| high | User.find callback dereferences undefined result on error, potentially crashing the process (unauthenticated DoS on /login) | routes/index.js:53 | agent |
| medium | User-controlled query parameter interpolated into Dust @if condition expression | views/about\_new.dust:4 | agent |
| medium | Stored todo content rendered via marked with unescaped output, on an old marked version | views/index.ejs:20 | agent |
| low | Session created for every anonymous request with no store or saveUninitialized setting (unbounded MemoryStore growth) | app.js:42 | agent |
| low | Unvalidated CSV locale passed to moment.locale(); old moment loads locale modules by name and the global locale persists | routes/index.js:292 | agent |

</details>

<details>
<summary>False positives (9)</summary>

| Finding | Place | Why |
| --- | --- | --- |
| Hardcoded password or secret | README.md:88 | Demo login examples in README.md and exploits/nosql-exploits.sh for the intentionally vulnerable app's local admin account (admin@snyk.io). The password is a documented training value for a local instance, not a credential for an external service. If the same password is used on any deployed instance, change it there. |
| Hardcoded password or secret | README.md:116 | Demo login examples in README.md and exploits/nosql-exploits.sh for the intentionally vulnerable app's local admin account (admin@snyk.io). The password is a documented training value for a local instance, not a credential for an external service. If the same password is used on any deployed instance, change it there. |
| Hardcoded password or secret | README.md:121 | Demo login examples in README.md and exploits/nosql-exploits.sh for the intentionally vulnerable app's local admin account (admin@snyk.io). The password is a documented training value for a local instance, not a credential for an external service. If the same password is used on any deployed instance, change it there. |
| Hardcoded password or secret | exploits/nosql-exploits.sh:10 | Demo login examples in README.md and exploits/nosql-exploits.sh for the intentionally vulnerable app's local admin account (admin@snyk.io). The password is a documented training value for a local instance, not a credential for an external service. If the same password is used on any deployed instance, change it there. |
| Hardcoded password or secret | exploits/nosql-exploits.sh:13 | Demo login examples in README.md and exploits/nosql-exploits.sh for the intentionally vulnerable app's local admin account (admin@snyk.io). The password is a documented training value for a local instance, not a credential for an external service. If the same password is used on any deployed instance, change it there. |
| Hardcoded password or secret | sarif.json:517 | sarif.json is a committed scanner report. These lines are code snippets copied into the report (cookieSession secret 'test...' and a 'UserOne' test fixture), not live configuration. The real session secret is in app.js (see new finding). |
| Hardcoded password or secret | sarif.json:1128 | sarif.json is a committed scanner report. These lines are code snippets copied into the report (cookieSession secret 'test...' and a 'UserOne' test fixture), not live configuration. The real session secret is in app.js (see new finding). |
| Hardcoded password or secret | tests/authentication.component.spec.js:11 | Unit test fixture in tests/authentication.component.spec.js setting a dummy password for a form-validation test. No real credential. (Separate note outside this area: line 1 has a malformed require string, require('assert)'), which will break the test file.) |
| Node debugger port published although no inspector is started | docker-compose.yml:10 | docker-compose.yml:10 publishes 9229, but nothing listens on it. The Dockerfile ENTRYPOINT is \["npm","start"\] and package.json:12 runs \`node app.js\` with no --inspect flag. A grep for inspect across the repo finds no inspector start. With no listener on 9229, the mapping does not widen the attack surface today. It is only a future-risk note. |

</details>
