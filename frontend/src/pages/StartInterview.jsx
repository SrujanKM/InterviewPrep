import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Upload, ArrowLeft, Briefcase, Loader2 } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function StartInterview() {
  const navigate = useNavigate();
  const [resume, setResume] = useState(null);
  const [jobTitle, setJobTitle] = useState('');
  const [company, setCompany] = useState('');
  const [experience, setExperience] = useState('');
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size must be less than 10MB');
        return;
      }
      setResume(file);
      toast.success('Resume uploaded!');
    }
  };

  const handleStartInterview = async (e) => {
    e.preventDefault();
    
    if (!resume) {
      toast.error('Please upload your resume');
      return;
    }

    setLoading(true);
    toast.loading('Analyzing your resume with AI... This may take 20-30 seconds', {
      id: 'interview-start',
      duration: Infinity
    });

    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('resume', resume);
      if (jobTitle) formData.append('job_title', jobTitle);
      if (company) formData.append('company', company);
      if (experience) formData.append('experience', experience);

      const response = await axios.post(`${API}/interview/start`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        },
        timeout: 60000  // 60 second timeout
      });

      toast.success('Interview started!', { id: 'interview-start' });
      navigate(`/interview/${response.data.session_id}`);
    } catch (error) {
      console.error('Error starting interview:', error);
      toast.error(error.response?.data?.detail || 'Failed to start interview', { id: 'interview-start' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dashboard-container" data-testid="start-interview-page">
      <div className="max-w-3xl mx-auto">
        <Button
          data-testid="back-to-dashboard-button"
          onClick={() => navigate('/dashboard')}
          variant="ghost"
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <Card className="p-8 bg-white/95 backdrop-blur-lg shadow-xl rounded-3xl">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full mb-4">
              <Briefcase className="w-8 h-8 text-indigo-600" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Start New Interview</h1>
            <p className="text-gray-600">
              Upload your resume and provide optional details to get personalized interview questions
            </p>
          </div>

          <form onSubmit={handleStartInterview} className="space-y-6">
            <div>
              <Label htmlFor="resume" className="text-base font-semibold">Resume (Required) *</Label>
              <div className="mt-2">
                <label
                  htmlFor="resume"
                  className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-indigo-300 rounded-2xl cursor-pointer bg-indigo-50/50 hover:bg-indigo-50 transition-colors"
                >
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <Upload className="w-10 h-10 mb-3 text-indigo-500" />
                    <p className="mb-2 text-sm text-gray-600">
                      <span className="font-semibold">Click to upload</span> or drag and drop
                    </p>
                    <p className="text-xs text-gray-500">PDF or DOCX (MAX. 10MB)</p>
                    {resume && (
                      <p className="mt-2 text-sm font-semibold text-indigo-600">
                        {resume.name}
                      </p>
                    )}
                  </div>
                  <input
                    id="resume"
                    data-testid="resume-upload-input"
                    type="file"
                    className="hidden"
                    accept=".pdf,.docx,.doc"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="jobTitle">Job Title (Optional)</Label>
                <Input
                  id="jobTitle"
                  data-testid="job-title-input"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Software Engineer"
                />
              </div>
              
              <div>
                <Label htmlFor="company">Company (Optional)</Label>
                <Input
                  id="company"
                  data-testid="company-input"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g., Google"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="experience">Experience Level (Optional)</Label>
              <Input
                id="experience"
                data-testid="experience-input"
                type="text"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="e.g., 3 years, Entry-level, Senior"
              />
            </div>

            <Button
              data-testid="begin-interview-button"
              type="submit"
              className="w-full btn-primary"
              size="lg"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Analyzing Resume with AI (20-30s)...
                </div>
              ) : (
                'Begin Interview'
              )}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
