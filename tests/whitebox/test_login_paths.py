"""White-box tests for app/auth/routes.py::login()  -- one test per independent path.
Run from the microblog directory:  python -m pytest -v ../whitebox/test_login_paths.py  (or python <file>)
CFG predicates:  P1 current_user.is_authenticated | P2 form.validate_on_submit()
                 P3 user is None | P4 not user.check_password() | P5 not next_page | P6 netloc != ''
Cyclomatic complexity V(G) = 6 predicates + 1 = 7  ->  7 basis paths -> 7 test cases.
"""
import sys, os, unittest
sys.path.insert(0, os.getcwd())
from app import create_app, db
from app.models import User
from config import Config


class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite://'
    WTF_CSRF_ENABLED = False


class LoginPaths(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.ctx = self.app.app_context(); self.ctx.push()
        db.create_all()
        u = User(username='susan', email='susan@example.com'); u.set_password('cat')
        db.session.add(u); db.session.commit()
        self.c = self.app.test_client()

    def tearDown(self):
        db.session.remove(); db.drop_all(); self.ctx.pop()

    def post(self, url='/auth/login', **data):
        return self.c.post(url, data=data, follow_redirects=False)

    # Path 1: P1 = True  (already authenticated) -> redirect to index
    def test_path1_already_authenticated(self):
        self.post(username='susan', password='cat')
        r = self.c.get('/auth/login')
        self.assertEqual(r.status_code, 302); self.assertTrue(r.headers['Location'].endswith('/index') or r.headers['Location'] == '/')

    # Path 2: P1 = False, P2 = False (GET / invalid form) -> render login template
    def test_path2_get_renders_form(self):
        r = self.c.get('/auth/login')
        self.assertEqual(r.status_code, 200); self.assertIn(b'Sign In', r.data)

    # Path 3: P2 = True, P3 = True (unknown user) -> flash + redirect to login
    def test_path3_unknown_user(self):
        r = self.post(username='nobody', password='cat')
        self.assertEqual(r.status_code, 302); self.assertIn('/auth/login', r.headers['Location'])

    # Path 4: P2 = True, P3 = False, P4 = True (wrong password) -> flash + redirect to login
    def test_path4_wrong_password(self):
        r = self.post(username='susan', password='dog')
        self.assertEqual(r.status_code, 302); self.assertIn('/auth/login', r.headers['Location'])

    # Path 5: valid credentials, P5 = True (no next) -> index
    def test_path5_valid_no_next(self):
        r = self.post(username='susan', password='cat')
        self.assertEqual(r.status_code, 302); self.assertNotIn('/auth/login', r.headers['Location'])

    # Path 6: valid credentials, P5 = False, P6 = True (external next URL) -> index (open redirect blocked)
    def test_path6_external_next_blocked(self):
        r = self.post('/auth/login?next=http://evil.example.com/x', username='susan', password='cat')
        self.assertEqual(r.status_code, 302); self.assertNotIn('evil.example.com', r.headers['Location'])

    # Path 7: valid credentials, P5 = False, P6 = False (internal next URL) -> next page
    def test_path7_internal_next_followed(self):
        r = self.post('/auth/login?next=/explore', username='susan', password='cat')
        self.assertEqual(r.status_code, 302); self.assertEqual(r.headers['Location'], '/explore')


if __name__ == '__main__':
    unittest.main(verbosity=2)
