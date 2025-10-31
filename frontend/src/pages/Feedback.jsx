import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import { ArrowLeft, Award, TrendingUp, MessageSquare, Target, Lightbulb, CheckCircle2, XCircle } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Feedback() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState(null);
  const [sessionData, setSessionData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFeedback();
  }, []);

  const fetchFeedback = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/interview/feedback/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setFeedback(response.data.feedback);
      setSessionData(response.data);
    } catch (error) {
      console.error('Error fetching feedback:', error);
      toast.error('Failed to load feedback');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="feedback-container">
        <div className="text-center">Loading feedback...</div>
      </div>
    );
  }

  if (!feedback) {
    return (
      <div className="feedback-container">
        <div className="text-center">No feedback available</div>
      </div>
    );
  }

  const overallScore = feedback.overall_score || 0;
  const technicalScore = feedback.technical_accuracy?.score || feedback.technical_accuracy || 0;
  const communicationScore = feedback.communication_skills?.score || feedback.communication_skills || 0;
  const confidenceScore = feedback.confidence_level?.score || feedback.confidence_level || 0;

  return (
    <div className="feedback-container" data-testid="feedback-page">
      <div className="feedback-content">
        <Button
          data-testid="back-to-dashboard-button"
          onClick={() => navigate('/dashboard')}
          variant="ghost"
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Interview Feedback</h1>
          <p className="text-gray-600">
            {sessionData?.job_title || 'Interview'}
            {sessionData?.company && ` at ${sessionData.company}`}
          </p>
          <p className="text-sm text-gray-500 mt-2">
            Completed on {new Date(sessionData?.completed_at).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
        </div>

        <div className="score-card" data-testid="overall-score">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Award className="w-10 h-10" />
            <h2 className="text-3xl font-bold">Overall Performance</h2>
          </div>
          <div className="score-value">{overallScore}/10</div>
          <Progress value={overallScore * 10} className="w-full max-w-md mx-auto h-3 bg-white/30" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="p-6 bg-gradient-to-br from-blue-50 to-cyan-50">
            <Target className="w-8 h-8 text-blue-600 mb-3" />
            <h3 className="font-bold text-lg mb-2">Technical Accuracy</h3>
            <div className="text-3xl font-bold text-blue-600">{technicalScore}/10</div>
            <Progress value={technicalScore * 10} className="mt-3" />
          </Card>

          <Card className="p-6 bg-gradient-to-br from-purple-50 to-pink-50">
            <MessageSquare className="w-8 h-8 text-purple-600 mb-3" />
            <h3 className="font-bold text-lg mb-2">Communication</h3>
            <div className="text-3xl font-bold text-purple-600">{communicationScore}/10</div>
            <Progress value={communicationScore * 10} className="mt-3" />
          </Card>

          <Card className="p-6 bg-gradient-to-br from-green-50 to-emerald-50">
            <TrendingUp className="w-8 h-8 text-green-600 mb-3" />
            <h3 className="font-bold text-lg mb-2">Confidence Level</h3>
            <div className="text-3xl font-bold text-green-600">{confidenceScore}/10</div>
            <Progress value={confidenceScore * 10} className="mt-3" />
          </Card>
        </div>

        {feedback.summary && (
          <Card className="p-6 mb-6 bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200">
            <h3 className="text-xl font-bold mb-3 flex items-center gap-2">
              <Award className="w-6 h-6 text-amber-600" />
              Summary
            </h3>
            <p className="text-gray-700 leading-relaxed">{feedback.summary}</p>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {feedback.strengths && feedback.strengths.length > 0 && (
            <Card className="p-6">
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-green-700">
                <CheckCircle2 className="w-6 h-6" />
                Strengths
              </h3>
              <ul className="space-y-2">
                {feedback.strengths.map((strength, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{strength}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {feedback.areas_for_improvement && feedback.areas_for_improvement.length > 0 && (
            <Card className="p-6">
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-orange-700">
                <XCircle className="w-6 h-6" />
                Areas for Improvement
              </h3>
              <ul className="space-y-2">
                {feedback.areas_for_improvement.map((area, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <XCircle className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{area}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {feedback.recommendations && feedback.recommendations.length > 0 && (
          <Card className="p-6 mb-6 bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-indigo-700">
              <Lightbulb className="w-6 h-6" />
              Recommendations for Practice
            </h3>
            <ul className="space-y-3">
              {feedback.recommendations.map((rec, index) => (
                <li key={index} className="flex items-start gap-3 p-3 bg-white/60 rounded-lg">
                  <span className="flex-shrink-0 w-6 h-6 bg-indigo-500 text-white rounded-full flex items-center justify-center text-sm font-bold">
                    {index + 1}
                  </span>
                  <span className="text-gray-700">{rec}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {feedback.feedback_text && (
          <Card className="p-6 mb-6">
            <h3 className="text-xl font-bold mb-3">Detailed Feedback</h3>
            <p className="text-gray-700 whitespace-pre-wrap">{feedback.feedback_text}</p>
          </Card>
        )}

        <div className="flex gap-4 justify-center mt-8">
          <Button
            data-testid="start-new-interview-button"
            onClick={() => navigate('/start-interview')}
            className="btn-primary"
            size="lg"
          >
            Start Another Interview
          </Button>
          <Button
            onClick={() => navigate('/dashboard')}
            variant="outline"
            size="lg"
          >
            Back to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
