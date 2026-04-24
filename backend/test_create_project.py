import requests
import json

BASE_URL = 'http://localhost:5000/api'

def login(username, password):
    response = requests.post(f'{BASE_URL}/auth/login', json={
        'username': username,
        'password': password
    })
    if response.status_code != 200:
        print(f"Login failed: {response.text}")
        return None
    return response.json()['access_token']

def create_project(token):
    headers = {'Authorization': f'Bearer {token}'}
    data = {
        'name': 'Test Project',
        'description': 'Created via script'
    }
    response = requests.post(f'{BASE_URL}/projects', json=data, headers=headers)
    print(f"Create Project Status: {response.status_code}")
    print(f"Create Project Response: {response.text}")

def main():
    # Assuming 'admin' user exists from previous steps
    token = login('admin', 'admin') # You might need to adjust password if you set it differently
    if token:
        create_project(token)

if __name__ == '__main__':
    main()
