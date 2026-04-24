import unittest

from app import create_app, db
from config import Config
from app.models import User, Project, Task, ProjectPermission


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'
    DEFAULT_RESET_PASSWORD = 'Sany318318'
    ADMIN_PROMOTE_KEY = 'sjysj31888'
    ADMIN_DEMOTE_KEY = 'sjyjj31888'
    MAX_ADMINS = 5


class AdminUserManagementTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()
        with self.app.app_context():
            db.create_all()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _register(self, username, password, role=None):
        payload = {'username': username, 'password': password}
        if role is not None:
            payload['role'] = role
        return self.client.post('/api/auth/register', json=payload)

    def _login_token(self, username, password):
        res = self.client.post('/api/auth/login', json={'username': username, 'password': password})
        self.assertEqual(200, res.status_code)
        return res.get_json()['access_token']

    def _auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def test_admin_can_reset_other_user_password_to_default(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('user1', 'oldpass', role='member').status_code)

        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        with self.app.app_context():
            user1 = User.query.filter_by(username='user1').first()
            self.assertIsNotNone(user1)
            user1_id = user1.id

        res = self.client.post(f'/api/admin/users/{user1_id}/reset-password', headers=admin_headers)
        self.assertEqual(200, res.status_code)

        res_old = self.client.post('/api/auth/login', json={'username': 'user1', 'password': 'oldpass'})
        self.assertEqual(401, res_old.status_code)

        res_new = self.client.post('/api/auth/login', json={'username': 'user1', 'password': TestConfig.DEFAULT_RESET_PASSWORD})
        self.assertEqual(200, res_new.status_code)

    def test_admin_cannot_reset_self(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        with self.app.app_context():
            admin_user = User.query.filter_by(username='admin').first()
            self.assertIsNotNone(admin_user)
            admin_id = admin_user.id

        res = self.client.post(f'/api/admin/users/{admin_id}/reset-password', headers=admin_headers)
        self.assertIn(res.status_code, [400, 403])

    def test_admin_cannot_reset_system_admin_by_other_admin(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('admin2', 'password', role='admin').status_code)

        admin2_token = self._login_token('admin2', 'password')
        admin2_headers = self._auth_headers(admin2_token)

        with self.app.app_context():
            system_admin = User.query.filter_by(username='admin').first()
            self.assertIsNotNone(system_admin)
            system_admin_id = system_admin.id

        res = self.client.post(f'/api/admin/users/{system_admin_id}/reset-password', headers=admin2_headers)
        self.assertIn(res.status_code, [400, 403])

    def test_admin_can_delete_other_user_and_cleanup_refs(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('user1', 'password', role='member').status_code)

        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        with self.app.app_context():
            admin_user = User.query.filter_by(username='admin').first()
            user1 = User.query.filter_by(username='user1').first()
            self.assertIsNotNone(admin_user)
            self.assertIsNotNone(user1)

            project = Project(name='项目A', created_by=user1.id)
            db.session.add(project)
            db.session.commit()

            task = Task(project_id=project.id, title='任务1', assignee_id=user1.id)
            db.session.add(task)

            perm = ProjectPermission(project_id=project.id, user_id=user1.id, permission='view', granted_by=admin_user.id)
            db.session.add(perm)

            db.session.commit()
            user1_id = user1.id

        res = self.client.delete(f'/api/admin/users/{user1_id}', headers=admin_headers)
        self.assertEqual(200, res.status_code)

        with self.app.app_context():
            self.assertIsNone(User.query.get(user1_id))
            self.assertEqual(0, ProjectPermission.query.filter_by(user_id=user1_id).count())
            self.assertEqual(0, Task.query.filter_by(assignee_id=user1_id).count())
            self.assertEqual(0, Project.query.filter_by(created_by=user1_id).count())

            task_rows = Task.query.all()
            self.assertTrue(all(t.assignee_id != user1_id for t in task_rows))

            project_rows = Project.query.all()
            self.assertTrue(all(p.created_by != user1_id for p in project_rows))

    def test_admin_cannot_delete_self_or_system_admin(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('admin2', 'password', role='admin').status_code)

        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        admin2_token = self._login_token('admin2', 'password')
        admin2_headers = self._auth_headers(admin2_token)

        with self.app.app_context():
            admin_user = User.query.filter_by(username='admin').first()
            admin2_user = User.query.filter_by(username='admin2').first()
            self.assertIsNotNone(admin_user)
            self.assertIsNotNone(admin2_user)
            admin_id = admin_user.id
            admin2_id = admin2_user.id

        res_self = self.client.delete(f'/api/admin/users/{admin_id}', headers=admin_headers)
        self.assertIn(res_self.status_code, [400, 403])

        res_sys = self.client.delete(f'/api/admin/users/{admin_id}', headers=admin2_headers)
        self.assertIn(res_sys.status_code, [400, 403])

        res_admin2_self = self.client.delete(f'/api/admin/users/{admin2_id}', headers=admin2_headers)
        self.assertIn(res_admin2_self.status_code, [400, 403])

        res_admin2_by_admin = self.client.delete(f'/api/admin/users/{admin2_id}', headers=admin_headers)
        self.assertIn(res_admin2_by_admin.status_code, [400, 403])

    def test_promote_to_admin_requires_key_and_enforces_max_admins(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        for i in range(1, 6):
            self.assertEqual(201, self._register(f'u{i}', 'password', role='member').status_code)

        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        with self.app.app_context():
            u1 = User.query.filter_by(username='u1').first()
            u5 = User.query.filter_by(username='u5').first()
            self.assertIsNotNone(u1)
            self.assertIsNotNone(u5)
            u1_id = u1.id
            u5_id = u5.id

        res_no_key = self.client.put(f'/api/admin/users/{u1_id}/role', json={'role': 'admin'}, headers=admin_headers)
        self.assertIn(res_no_key.status_code, [400, 403])

        for i in range(1, 5):
            with self.app.app_context():
                u = User.query.filter_by(username=f'u{i}').first()
                self.assertIsNotNone(u)
                uid = u.id
            res_ok = self.client.put(
                f'/api/admin/users/{uid}/role',
                json={'role': 'admin', 'key': TestConfig.ADMIN_PROMOTE_KEY},
                headers=admin_headers
            )
            self.assertEqual(200, res_ok.status_code)

        res_exceed = self.client.put(
            f'/api/admin/users/{u5_id}/role',
            json={'role': 'admin', 'key': TestConfig.ADMIN_PROMOTE_KEY},
            headers=admin_headers
        )
        self.assertIn(res_exceed.status_code, [400, 403])

    def test_demote_admin_requires_key(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('u1', 'password', role='member').status_code)

        admin_token = self._login_token('admin', 'password')
        admin_headers = self._auth_headers(admin_token)

        with self.app.app_context():
            u1 = User.query.filter_by(username='u1').first()
            self.assertIsNotNone(u1)
            u1_id = u1.id

        promote = self.client.put(
            f'/api/admin/users/{u1_id}/role',
            json={'role': 'admin', 'key': TestConfig.ADMIN_PROMOTE_KEY},
            headers=admin_headers
        )
        self.assertEqual(200, promote.status_code)

        res_no_key = self.client.put(
            f'/api/admin/users/{u1_id}/role',
            json={'role': 'member'},
            headers=admin_headers
        )
        self.assertIn(res_no_key.status_code, [400, 403])

        res_bad_key = self.client.put(
            f'/api/admin/users/{u1_id}/role',
            json={'role': 'member', 'key': 'wrong'},
            headers=admin_headers
        )
        self.assertIn(res_bad_key.status_code, [400, 403])

        res_ok = self.client.put(
            f'/api/admin/users/{u1_id}/role',
            json={'role': 'member', 'key': TestConfig.ADMIN_DEMOTE_KEY},
            headers=admin_headers
        )
        self.assertEqual(200, res_ok.status_code)


if __name__ == '__main__':
    unittest.main()

