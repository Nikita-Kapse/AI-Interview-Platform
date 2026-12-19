import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileText, Upload, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/utils/authFetch';
import { auth } from '@/firebase';

export default function PostJob() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('Remote');
  const [employmentType, setEmploymentType] = useState('full-time');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [activeTab, setActiveTab] = useState<'type' | 'pdf'>('type');
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pre-fill company from user profile
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`);
        if (res.ok) {
          const data = await res.json();
          if (data.organization) setCompany(data.organization);
        }
      } catch { /* silent */ }
    };
    fetchProfile();
  }, []);

  const handleSubmit = async () => {
    if (!title.trim() || !company.trim()) {
      toast.error('Title and company are required');
      return;
    }
    if (activeTab === 'type' && !description.trim()) {
      toast.error('Job description is required');
      return;
    }
    if (activeTab === 'pdf' && !jdFile) {
      toast.error('Please upload a JD PDF');
      return;
    }

    setSubmitting(true);
    try {
      const baseUrl = `${import.meta.env.VITE_GATEWAY_URL}/api/jobs`;
      let response: Response;

      if (activeTab === 'pdf' && jdFile) {
        const token = await auth.currentUser?.getIdToken();
        const formData = new FormData();
        formData.append('jdPdf', jdFile);
        formData.append('title', title);
        formData.append('company', company);
        formData.append('location', location);
        formData.append('employmentType', employmentType);
        if (requirements) formData.append('requirements', requirements);

        response = await fetch(baseUrl, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
      } else {
        response = await authFetch(baseUrl, {
          method: 'POST',
          body: JSON.stringify({ title, company, location, employmentType, description, requirements })
        });
      }

      if (response.ok) {
        toast.success('Job posted successfully!');
        navigate('/interviewer/jobs');
      } else {
        const err = await response.json();
        toast.error(err.error || 'Failed to post job');
      }
    } catch {
      toast.error('Failed to post job');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout role="interviewer">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Post a Job</h1>
          <p className="text-muted-foreground">Create a new job posting for applicants to discover and apply</p>
        </div>

        <div className="rounded-xl border bg-card p-6 space-y-5">
          {/* Basic Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Job Title *</label>
              <Input
                placeholder="e.g. Senior Frontend Developer"
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Company *</label>
              <Input
                placeholder="e.g. Acme Corp"
                value={company}
                onChange={e => setCompany(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Location</label>
              <Input
                placeholder="e.g. Remote, Bangalore, New York"
                value={location}
                onChange={e => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Employment Type</label>
              <Select value={employmentType} onValueChange={setEmploymentType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full-time">Full-time</SelectItem>
                  <SelectItem value="part-time">Part-time</SelectItem>
                  <SelectItem value="contract">Contract</SelectItem>
                  <SelectItem value="internship">Internship</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Job Description */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Job Description *</label>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'type' | 'pdf')}>
              <TabsList className="mb-3">
                <TabsTrigger value="type" className="gap-2">
                  <FileText className="h-4 w-4" /> Type / Paste
                </TabsTrigger>
                <TabsTrigger value="pdf" className="gap-2">
                  <Upload className="h-4 w-4" /> Upload PDF
                </TabsTrigger>
              </TabsList>

              <TabsContent value="type">
                <Textarea
                  placeholder="Paste or type the full job description here..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={8}
                />
              </TabsContent>

              <TabsContent value="pdf">
                <div
                  className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {jdFile ? (
                    <div className="flex items-center justify-center gap-2 text-green-600">
                      <CheckCircle className="h-5 w-5" />
                      <span className="text-sm font-medium">{jdFile.name}</span>
                    </div>
                  ) : (
                    <div className="text-muted-foreground">
                      <Upload className="h-8 w-8 mx-auto mb-2" />
                      <p className="text-sm">Click to upload JD as PDF</p>
                      <p className="text-xs mt-1">Max 5MB, PDF only. Text will be extracted automatically.</p>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) setJdFile(file);
                  }}
                />
              </TabsContent>
            </Tabs>
          </div>

          {/* Requirements */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Requirements (optional)</label>
            <Textarea
              placeholder="List specific skills, qualifications, or experience requirements..."
              value={requirements}
              onChange={e => setRequirements(e.target.value)}
              rows={4}
            />
          </div>

          <Button
            className="w-full"
            size="lg"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? 'Posting...' : 'Post Job'}
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
