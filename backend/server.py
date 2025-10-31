from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
from emergentintegrations.llm.chat import LlmChat, UserMessage
import base64
import json


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-super-secret-jwt-key')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
JWT_EXPIRATION_HOURS = int(os.environ.get('JWT_EXPIRATION_HOURS', '72'))

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

security = HTTPBearer()

# ==================== MODELS ====================

class UserRegister(BaseModel):
    username: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: EmailStr
    password_hash: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserResponse(BaseModel):
    id: str
    username: str
    email: str
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class InterviewStartRequest(BaseModel):
    job_title: Optional[str] = None
    company: Optional[str] = None
    experience: Optional[str] = None

class InterviewSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    resume_content: str
    job_title: Optional[str] = None
    company: Optional[str] = None
    experience: Optional[str] = None
    questions: List[Dict[str, Any]] = Field(default_factory=list)
    current_question_index: int = 0
    status: str = "active"  # active, completed
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: Optional[datetime] = None
    feedback: Optional[Dict[str, Any]] = None

class QuestionResponse(BaseModel):
    question: str
    question_number: int
    total_questions: Optional[int] = None
    is_final: bool = False

class AnswerSubmit(BaseModel):
    answer_text: str
    audio_data: Optional[str] = None  # base64 encoded
    video_data: Optional[str] = None  # base64 encoded

class SessionResponse(BaseModel):
    id: str
    job_title: Optional[str]
    company: Optional[str]
    status: str
    created_at: datetime
    total_questions: int
    completed: bool

# ==================== HELPER FUNCTIONS ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_access_token(user_id: str, email: str) -> str:
    expiration = datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": expiration
    }
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ==================== AUTHENTICATION ROUTES ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserRegister):
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    user = User(
        username=user_data.username,
        email=user_data.email,
        password_hash=hash_password(user_data.password)
    )
    
    user_dict = user.model_dump()
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    
    # Create token
    token = create_access_token(user.id, user.email)
    
    user_response = UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        created_at=user.created_at
    )
    
    return TokenResponse(access_token=token, user=user_response)

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_access_token(user['id'], user['email'])
    
    if isinstance(user['created_at'], str):
        user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    user_response = UserResponse(
        id=user['id'],
        username=user['username'],
        email=user['email'],
        created_at=user['created_at']
    )
    
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    if isinstance(current_user['created_at'], str):
        current_user['created_at'] = datetime.fromisoformat(current_user['created_at'])
    
    return UserResponse(
        id=current_user['id'],
        username=current_user['username'],
        email=current_user['email'],
        created_at=current_user['created_at']
    )

# ==================== INTERVIEW ROUTES ====================

@api_router.post("/interview/start")
async def start_interview(
    resume: UploadFile = File(...),
    job_title: Optional[str] = Form(None),
    company: Optional[str] = Form(None),
    experience: Optional[str] = Form(None),
    current_user: dict = Depends(get_current_user)
):
    # Read resume content
    resume_bytes = await resume.read()
    resume_content = base64.b64encode(resume_bytes).decode('utf-8')
    
    # Create interview session
    session = InterviewSession(
        user_id=current_user['id'],
        resume_content=resume_content,
        job_title=job_title,
        company=company,
        experience=experience
    )
    
    # Parse resume with Gemini
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"resume_parse_{session.id}",
            system_message="You are an expert resume analyzer and technical interviewer. Extract key skills, experience, and technical competencies from resumes."
        ).with_model("gemini", "gemini-2.5-pro")
        
        resume_text = f"Uploaded resume for {job_title or 'a position'}" + (f" at {company}" if company else "") + (f" with {experience} experience" if experience else "")
        
        parse_message = UserMessage(
            text=f"""Analyze this resume context and extract:
1. Key technical skills
2. Experience level
3. Domain expertise
4. Projects and technologies

Context: {resume_text}

Provide a structured summary in JSON format with keys: skills, experience_level, domains, technologies."""
        )
        
        parse_response = await chat.send_message(parse_message)
        
        # Generate first question
        question_chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"interview_{session.id}",
            system_message=f"""You are an expert technical interviewer conducting a realistic interview for a {job_title or 'technical position'}{' at ' + company if company else ''}.
            
Based on the candidate's profile: {parse_response}
            
Conduct a professional interview with:
- Technical questions relevant to their skills
- Behavioral questions
- Situational questions
- Follow-up questions based on responses

Ask ONE question at a time. Make questions progressively challenging based on their experience level."""
        ).with_model("gemini", "gemini-2.5-pro")
        
        first_q_message = UserMessage(
            text="Generate the first interview question. Make it warm and welcoming to start the interview. Return ONLY the question text, nothing else."
        )
        
        first_question = await question_chat.send_message(first_q_message)
        
        session.questions.append({
            "question": first_question,
            "answer": None,
            "timestamp": datetime.now(timezone.utc).isoformat()
        })
        
    except Exception as e:
        logger.error(f"Error in Gemini API: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to start interview: {str(e)}")
    
    # Save session
    session_dict = session.model_dump()
    session_dict['created_at'] = session_dict['created_at'].isoformat()
    if session_dict.get('completed_at'):
        session_dict['completed_at'] = session_dict['completed_at'].isoformat()
    
    await db.interview_sessions.insert_one(session_dict)
    
    return {
        "session_id": session.id,
        "message": "Interview started successfully",
        "first_question": first_question
    }

@api_router.get("/interview/question/{session_id}", response_model=QuestionResponse)
async def get_current_question(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    session = await db.interview_sessions.find_one(
        {"id": session_id, "user_id": current_user['id']},
        {"_id": 0}
    )
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if session['status'] != 'active':
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    current_idx = session['current_question_index']
    if current_idx >= len(session['questions']):
        return QuestionResponse(
            question="",
            question_number=current_idx + 1,
            is_final=True
        )
    
    current_q = session['questions'][current_idx]
    
    return QuestionResponse(
        question=current_q['question'],
        question_number=current_idx + 1,
        is_final=False
    )

@api_router.post("/interview/respond/{session_id}")
async def submit_response(
    session_id: str,
    answer: AnswerSubmit,
    current_user: dict = Depends(get_current_user)
):
    session = await db.interview_sessions.find_one(
        {"id": session_id, "user_id": current_user['id']},
        {"_id": 0}
    )
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if session['status'] != 'active':
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    current_idx = session['current_question_index']
    
    # Update answer for current question
    session['questions'][current_idx]['answer'] = answer.answer_text
    session['questions'][current_idx]['audio_data'] = answer.audio_data
    session['questions'][current_idx]['video_data'] = answer.video_data
    session['questions'][current_idx]['answered_at'] = datetime.now(timezone.utc).isoformat()
    
    # Generate next question based on answer
    try:
        question_chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"interview_{session_id}",
            system_message=f"""You are an expert technical interviewer. Continue the interview naturally.
            Previous questions and answers:
            {json.dumps(session['questions'][:current_idx+1], indent=2)}
            
            Generate follow-up or new questions based on:
            - The candidate's response quality
            - Technical depth needed
            - Areas to explore further
            
            Decide if this should be the last question (after 5-8 questions typically) or continue."""
        ).with_model("gemini", "gemini-2.5-pro")
        
        next_q_message = UserMessage(
            text=f"""The candidate just answered: "{answer.answer_text}"
            
            Should we:
            1. Ask a follow-up question on this topic
            2. Move to a new topic
            3. End the interview (if we've covered enough ground)
            
            If continuing, return ONLY the next question text.
            If ending, return exactly: "END_INTERVIEW"""
        )
        
        next_question = await question_chat.send_message(next_q_message)
        
        if "END_INTERVIEW" in next_question:
            # Interview complete
            session['status'] = 'completed'
            session['completed_at'] = datetime.now(timezone.utc).isoformat()
            
            await db.interview_sessions.update_one(
                {"id": session_id},
                {"$set": session}
            )
            
            return {
                "message": "Interview completed",
                "next_question": None,
                "interview_complete": True
            }
        else:
            # Add next question
            session['questions'].append({
                "question": next_question,
                "answer": None,
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
            
            session['current_question_index'] = current_idx + 1
            
            await db.interview_sessions.update_one(
                {"id": session_id},
                {"$set": session}
            )
            
            return {
                "message": "Answer submitted",
                "next_question": next_question,
                "question_number": current_idx + 2,
                "interview_complete": False
            }
            
    except Exception as e:
        logger.error(f"Error generating next question: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate next question: {str(e)}")

@api_router.post("/interview/end/{session_id}")
async def end_interview(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    session = await db.interview_sessions.find_one(
        {"id": session_id, "user_id": current_user['id']},
        {"_id": 0}
    )
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Generate comprehensive feedback
    try:
        feedback_chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"feedback_{session_id}",
            system_message="You are an expert interview evaluator. Provide detailed, constructive feedback on interview performance."
        ).with_model("gemini", "gemini-2.5-pro")
        
        feedback_message = UserMessage(
            text=f"""Analyze this interview performance and provide detailed feedback:
            
Job Title: {session.get('job_title', 'Not specified')}
Company: {session.get('company', 'Not specified')}
Experience: {session.get('experience', 'Not specified')}

Interview Questions and Answers:
{json.dumps(session['questions'], indent=2)}

Provide feedback in JSON format with these keys:
- technical_accuracy: Score 1-10 and detailed comments
- communication_skills: Score 1-10 and detailed comments
- confidence_level: Score 1-10 and detailed comments
- strengths: List of 3-5 key strengths
- areas_for_improvement: List of 3-5 specific areas to improve
- overall_score: Overall score 1-10
- summary: Brief overall summary
- recommendations: List of 3-5 specific practice recommendations"""
        )
        
        feedback_response = await feedback_chat.send_message(feedback_message)
        
        # Try to parse as JSON, fallback to text
        try:
            feedback_data = json.loads(feedback_response)
        except:
            feedback_data = {"feedback_text": feedback_response}
        
        session['feedback'] = feedback_data
        session['status'] = 'completed'
        session['completed_at'] = datetime.now(timezone.utc).isoformat()
        
        await db.interview_sessions.update_one(
            {"id": session_id},
            {"$set": session}
        )
        
        return {
            "message": "Interview ended and feedback generated",
            "feedback": feedback_data
        }
        
    except Exception as e:
        logger.error(f"Error generating feedback: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate feedback: {str(e)}")

@api_router.get("/interview/sessions", response_model=List[SessionResponse])
async def get_user_sessions(
    current_user: dict = Depends(get_current_user)
):
    sessions = await db.interview_sessions.find(
        {"user_id": current_user['id']},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    result = []
    for session in sessions:
        if isinstance(session['created_at'], str):
            session['created_at'] = datetime.fromisoformat(session['created_at'])
        
        result.append(SessionResponse(
            id=session['id'],
            job_title=session.get('job_title'),
            company=session.get('company'),
            status=session['status'],
            created_at=session['created_at'],
            total_questions=len(session['questions']),
            completed=session['status'] == 'completed'
        ))
    
    return result

@api_router.get("/interview/feedback/{session_id}")
async def get_feedback(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    session = await db.interview_sessions.find_one(
        {"id": session_id, "user_id": current_user['id']},
        {"_id": 0}
    )
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if session['status'] != 'completed':
        raise HTTPException(status_code=400, detail="Interview not completed yet")
    
    return {
        "session_id": session_id,
        "feedback": session.get('feedback'),
        "questions": session['questions'],
        "job_title": session.get('job_title'),
        "company": session.get('company'),
        "created_at": session['created_at'],
        "completed_at": session.get('completed_at')
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()