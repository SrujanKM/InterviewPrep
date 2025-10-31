import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { PlusCircle, Clock, CheckCircle2, TrendingUp, LogOut } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      const [userRes, sessionsRes] = await Promise.all([
        axios.get(`${API}/auth/me`, { headers }),
        axios.get(`${API}/interview/sessions`, { headers })
      ]);

      setUser(userRes.data);
      setSessions(sessionsRes.data);
    } catch (error) {
      console.error('Error fetching dashboard:', error);
      if (error.response?.status === 401) {
        localStorage.clear();
        navigate('/login');
      }
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    toast.success('Logged out successfully');
    navigate('/login');
  };

  const completedSessions = sessions.filter(s => s.completed).length;
  const totalQuestions = sessions.reduce((sum, s) => sum + s.total_questions, 0);

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="text-center">Loading...</div>
      </div>
    );
  }

  return (
    <div className="dashboard-container" data-testid="dashboard-page">
      <div className="dashboard-header">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Interview Prep AI</h2>
          <p className="text-gray-600">{user?.username}</p>
        </div>
        <Button
          data-testid="logout-button"
          onClick={handleLogout}
          variant="outline"
          className="btn-logout"
        >
          <LogOut className="w-4 h-4 mr-2" />
          Logout
        </Button>
      </div>

      <div className="dashboard-content">
        <div className="welcome-section">
          <h1 className="welcome-title">Welcome back, {user?.username}! 👋</h1>
          <p className="text-gray-600 text-lg mb-6">
            Ready to ace your next interview? Start a new practice session or review your past performances.
          </p>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Card className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border-indigo-200">
              <div className="flex items-center gap-3">
                <Clock className="w-8 h-8 text-indigo-600" />
                <div>
                  <p className="text-sm text-gray-600">Total Sessions</p>
                  <p className="text-2xl font-bold text-gray-900">{sessions.length}</p>
                </div>
              </div>
            </Card>
            
            <Card className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 border-emerald-200">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                <div>
                  <p className="text-sm text-gray-600">Completed</p>
                  <p className="text-2xl font-bold text-gray-900">{completedSessions}</p>
                </div>
              </div>
            </Card>
            
            <Card className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
              <div className="flex items-center gap-3">
                <TrendingUp className="w-8 h-8 text-purple-600" />
                <div>
                  <p className="text-sm text-gray-600">Questions Answered</p>
                  <p className="text-2xl font-bold text-gray-900">{totalQuestions}</p>
                </div>
              </div>
            </Card>
          </div>

          <Button
            data-testid="start-new-interview-button"
            onClick={() => navigate('/start-interview')}
            className="btn-primary"
            size="lg"
          >
            <PlusCircle className="w-5 h-5 mr-2" />
            Start New Interview
          </Button>
        </div>

        <div>
          <h2 className="text-2xl font-bold mb-4">Your Interview Sessions</h2>
          
          {sessions.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-gray-500">No interview sessions yet. Start your first one!</p>
            </Card>
          ) : (
            <div className="sessions-grid">
              {sessions.map((session) => (
                <Card
                  key={session.id}
                  className="session-card"
                  data-testid={`session-card-${session.id}`}
                  onClick={() => {
                    if (session.completed) {
                      navigate(`/feedback/${session.id}`);
                    } else {
                      navigate(`/interview/${session.id}`);
                    }
                  }}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-bold text-lg text-gray-900">
                        {session.job_title || 'Interview Session'}
                      </h3>
                      {session.company && (
                        <p className="text-sm text-gray-600">{session.company}</p>
                      )}
                    </div>
                    {session.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                    ) : (
                      <Clock className="w-5 h-5 text-orange-500" />
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                    <span>{session.total_questions} questions</span>
                    <span>•</span>
                    <span>{session.completed ? 'Completed' : 'In Progress'}</span>
                  </div>
                  
                  <p className="text-xs text-gray-500">
                    {new Date(session.created_at).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
