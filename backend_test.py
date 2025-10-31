import requests
import sys
import json
import os
import tempfile
from datetime import datetime
from pathlib import Path

class InterviewPrepAPITester:
    def __init__(self, base_url="https://job-simulator-4.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.user_data = None
        self.session_id = None
        self.tests_run = 0
        self.tests_passed = 0

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if headers:
            test_headers.update(headers)
        
        if self.token and 'Authorization' not in test_headers:
            test_headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                if files:
                    # Remove Content-Type for multipart/form-data
                    if 'Content-Type' in test_headers:
                        del test_headers['Content-Type']
                    response = requests.post(url, data=data, files=files, headers=test_headers)
                else:
                    response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                except:
                    print(f"   Response: {response.text[:200]}...")
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                print(f"   Response: {response.text[:500]}")

            return success, response.json() if response.text and response.status_code < 500 else {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_user_registration(self):
        """Test user registration"""
        timestamp = datetime.now().strftime('%H%M%S')
        user_data = {
            "username": f"testuser_{timestamp}",
            "email": f"test_{timestamp}@example.com",
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=user_data
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.user_data = response['user']
            print(f"   Registered user: {self.user_data['username']}")
            return True
        return False

    def test_user_login(self):
        """Test user login with existing credentials"""
        if not self.user_data:
            print("❌ No user data available for login test")
            return False
            
        login_data = {
            "email": self.user_data['email'],
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "User Login",
            "POST",
            "auth/login",
            200,
            data=login_data
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            print(f"   Logged in user: {response['user']['username']}")
            return True
        return False

    def test_get_user_profile(self):
        """Test getting current user profile"""
        success, response = self.run_test(
            "Get User Profile",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_start_interview(self):
        """Test starting an interview with resume upload"""
        # Create a dummy PDF file
        with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp_file:
            tmp_file.write(b'%PDF-1.4\n1 0 obj\n<<\n/Type /Catalog\n/Pages 2 0 R\n>>\nendobj\n2 0 obj\n<<\n/Type /Pages\n/Kids [3 0 R]\n/Count 1\n>>\nendobj\n3 0 obj\n<<\n/Type /Page\n/Parent 2 0 R\n/MediaBox [0 0 612 792]\n>>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000074 00000 n \n0000000120 00000 n \ntrailer\n<<\n/Size 4\n/Root 1 0 R\n>>\nstartxref\n179\n%%EOF')
            tmp_file_path = tmp_file.name

        try:
            with open(tmp_file_path, 'rb') as f:
                files = {'resume': ('test_resume.pdf', f, 'application/pdf')}
                data = {
                    'job_title': 'Software Engineer',
                    'company': 'Test Company',
                    'experience': '3 years'
                }
                
                success, response = self.run_test(
                    "Start Interview",
                    "POST",
                    "interview/start",
                    200,
                    data=data,
                    files=files
                )
                
                if success and 'session_id' in response:
                    self.session_id = response['session_id']
                    print(f"   Started interview session: {self.session_id}")
                    return True
                return False
        finally:
            os.unlink(tmp_file_path)

    def test_get_current_question(self):
        """Test getting current interview question"""
        if not self.session_id:
            print("❌ No session ID available for question test")
            return False
            
        success, response = self.run_test(
            "Get Current Question",
            "GET",
            f"interview/question/{self.session_id}",
            200
        )
        
        if success and 'question' in response:
            print(f"   Question: {response['question'][:100]}...")
            return True
        return False

    def test_submit_answer(self):
        """Test submitting an answer"""
        if not self.session_id:
            print("❌ No session ID available for answer submission test")
            return False
            
        answer_data = {
            "answer_text": "This is a test answer for the interview question. I have experience with Python, JavaScript, and various frameworks.",
            "audio_data": None,
            "video_data": None
        }
        
        success, response = self.run_test(
            "Submit Answer",
            "POST",
            f"interview/respond/{self.session_id}",
            200,
            data=answer_data
        )
        
        if success:
            if response.get('interview_complete'):
                print("   Interview marked as complete")
            else:
                print(f"   Next question: {response.get('next_question', 'N/A')[:100]}...")
            return True
        return False

    def test_get_user_sessions(self):
        """Test getting user's interview sessions"""
        success, response = self.run_test(
            "Get User Sessions",
            "GET",
            "interview/sessions",
            200
        )
        
        if success and isinstance(response, list):
            print(f"   Found {len(response)} sessions")
            return True
        return False

    def test_end_interview(self):
        """Test ending an interview"""
        if not self.session_id:
            print("❌ No session ID available for end interview test")
            return False
            
        success, response = self.run_test(
            "End Interview",
            "POST",
            f"interview/end/{self.session_id}",
            200
        )
        
        if success and 'feedback' in response:
            print("   Interview ended with feedback generated")
            return True
        return False

    def test_get_feedback(self):
        """Test getting interview feedback"""
        if not self.session_id:
            print("❌ No session ID available for feedback test")
            return False
            
        success, response = self.run_test(
            "Get Feedback",
            "GET",
            f"interview/feedback/{self.session_id}",
            200
        )
        
        if success and 'feedback' in response:
            print("   Feedback retrieved successfully")
            return True
        return False

    def test_invalid_endpoints(self):
        """Test invalid endpoints and error handling"""
        print("\n🔍 Testing Error Handling...")
        
        # Test invalid login
        invalid_login = {
            "email": "nonexistent@example.com",
            "password": "wrongpassword"
        }
        
        success, _ = self.run_test(
            "Invalid Login",
            "POST",
            "auth/login",
            401,
            data=invalid_login
        )
        
        # Test unauthorized access
        old_token = self.token
        self.token = "invalid_token"
        
        success2, _ = self.run_test(
            "Unauthorized Access",
            "GET",
            "auth/me",
            401
        )
        
        self.token = old_token
        return success and success2

def main():
    print("🚀 Starting AI Interview Prep API Tests")
    print("=" * 50)
    
    tester = InterviewPrepAPITester()
    
    # Test sequence
    tests = [
        ("User Registration", tester.test_user_registration),
        ("User Login", tester.test_user_login),
        ("Get User Profile", tester.test_get_user_profile),
        ("Start Interview", tester.test_start_interview),
        ("Get Current Question", tester.test_get_current_question),
        ("Submit Answer", tester.test_submit_answer),
        ("Get User Sessions", tester.test_get_user_sessions),
        ("End Interview", tester.test_end_interview),
        ("Get Feedback", tester.test_get_feedback),
        ("Error Handling", tester.test_invalid_endpoints)
    ]
    
    for test_name, test_func in tests:
        try:
            result = test_func()
            if not result:
                print(f"❌ {test_name} failed - stopping critical path tests")
                # Continue with remaining tests but note the failure
        except Exception as e:
            print(f"❌ {test_name} crashed: {str(e)}")
    
    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    print(f"✅ Success Rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print("⚠️  Some tests failed - check logs above")
        return 1

if __name__ == "__main__":
    sys.exit(main())