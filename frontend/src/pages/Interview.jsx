import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Mic, MicOff, Video, VideoOff, Send, Loader2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Interview() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [questionNumber, setQuestionNumber] = useState(1);
  const [answer, setAnswer] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interviewComplete, setInterviewComplete] = useState(false);
  
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    fetchCurrentQuestion();
    return () => {
      stopMediaRecording();
    };
  }, []);

  useEffect(() => {
    if (question && !isSpeaking) {
      speakQuestion(question);
    }
  }, [question]);

  const fetchCurrentQuestion = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/interview/question/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.is_final) {
        setInterviewComplete(true);
        handleEndInterview();
      } else {
        setQuestion(response.data.question);
        setQuestionNumber(response.data.question_number);
      }
    } catch (error) {
      console.error('Error fetching question:', error);
      toast.error('Failed to load question');
    }
  };

  const speakQuestion = (text) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1;
      utterance.volume = 1;
      
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      
      window.speechSynthesis.speak(utterance);
    }
  };

  const startMediaRecording = async () => {
    try {
      const constraints = {
        audio: true,
        video: isVideoEnabled
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (isVideoEnabled && videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      toast.success('Recording started');
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Failed to start recording. Please check your microphone permissions.');
    }
  };

  const stopMediaRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    }
  };

  const toggleVideo = async () => {
    if (isVideoEnabled) {
      setIsVideoEnabled(false);
      if (streamRef.current) {
        const videoTrack = streamRef.current.getVideoTracks()[0];
        if (videoTrack) videoTrack.stop();
      }
    } else {
      setIsVideoEnabled(true);
      if (isRecording) {
        stopMediaRecording();
        setTimeout(() => startMediaRecording(), 300);
      }
    }
  };

  const handleSubmitAnswer = async () => {
    if (!answer.trim()) {
      toast.error('Please provide an answer');
      return;
    }

    setLoading(true);
    toast.loading('Submitting answer and generating next question... (10-15s)', {
      id: 'submit-answer',
      duration: Infinity
    });
    stopMediaRecording();

    try {
      const token = localStorage.getItem('token');
      
      let audioData = null;
      if (audioChunksRef.current.length > 0) {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        audioData = await new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result.split(',')[1]);
          reader.readAsDataURL(audioBlob);
        });
      }

      const response = await axios.post(
        `${API}/interview/respond/${sessionId}`,
        {
          answer_text: answer,
          audio_data: audioData
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 45000  // 45 second timeout
        }
      );

      if (response.data.interview_complete) {
        toast.success('Interview completed!', { id: 'submit-answer' });
        handleEndInterview();
      } else {
        setQuestion(response.data.next_question);
        setQuestionNumber(response.data.question_number);
        setAnswer('');
        audioChunksRef.current = [];
        toast.success('Answer submitted!', { id: 'submit-answer' });
      }
    } catch (error) {
      console.error('Error submitting answer:', error);
      toast.error('Failed to submit answer', { id: 'submit-answer' });
    } finally {
      setLoading(false);
    }
  };

  const handleEndInterview = async () => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${API}/interview/end/${sessionId}`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      
      navigate(`/feedback/${sessionId}`);
    } catch (error) {
      console.error('Error ending interview:', error);
      toast.error('Failed to end interview');
    }
  };

  if (interviewComplete) {
    return (
      <div className="interview-container">
        <Card className="interview-box text-center">
          <h2 className="text-2xl font-bold mb-4">Interview Complete!</h2>
          <p className="text-gray-600 mb-6">Generating your feedback report...</p>
          <Loader2 className="w-12 h-12 animate-spin mx-auto text-indigo-600" />
        </Card>
      </div>
    );
  }

  return (
    <div className="interview-container" data-testid="interview-page">
      <div className="interview-box">
        <div className="mb-6">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm text-gray-600 font-semibold">
              Question {questionNumber}
            </span>
            {isSpeaking && (
              <span className="text-sm text-indigo-600 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Speaking...
              </span>
            )}
          </div>
          <div className="question-display" data-testid="interview-question">
            {question}
          </div>
        </div>

        {isVideoEnabled && (
          <video
            ref={videoRef}
            autoPlay
            muted
            className="video-preview"
            data-testid="video-preview"
          />
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Your Answer
            </label>
            <Textarea
              data-testid="answer-textarea"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type your answer here or record audio..."
              rows={6}
              className="w-full"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              data-testid="toggle-audio-button"
              onClick={isRecording ? stopMediaRecording : startMediaRecording}
              variant={isRecording ? 'destructive' : 'outline'}
              className="flex items-center gap-2"
            >
              {isRecording ? (
                <>
                  <MicOff className="w-4 h-4" />
                  Stop Recording
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Start Recording
                </>
              )}
            </Button>

            <Button
              data-testid="toggle-video-button"
              onClick={toggleVideo}
              variant="outline"
              className="flex items-center gap-2"
            >
              {isVideoEnabled ? (
                <>
                  <VideoOff className="w-4 h-4" />
                  Disable Video
                </>
              ) : (
                <>
                  <Video className="w-4 h-4" />
                  Enable Video
                </>
              )}
            </Button>

            <Button
              data-testid="submit-answer-button"
              onClick={handleSubmitAnswer}
              disabled={loading}
              className="btn-primary ml-auto"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Submit Answer
                </>
              )}
            </Button>
          </div>

          <div className="flex justify-center mt-6">
            <Button
              data-testid="end-interview-button"
              onClick={handleEndInterview}
              variant="outline"
              className="text-gray-600"
            >
              End Interview Early
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
